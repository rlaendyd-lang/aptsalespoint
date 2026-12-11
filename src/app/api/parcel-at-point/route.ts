import { NextRequest, NextResponse } from 'next/server';

const DEFAULT_DOMAIN = 'https://aptsalespoint.vercel.app';

export interface ParcelAtPointResult {
  found: boolean;
  pnu: string;
  jibun: string;
  addr: string;
  jimok: string;
  areaSqm: number;
  areaPyeong: number;
  officialPricePerSqm: number | null;
  officialPricePerPyeongManwon: number | null;
  landUseZones: string[];
  polygonLatLng: Array<[number, number]>; // [lat, lng]
  polygonMeters: Array<{ x: number; y: number }>;
  centerLat: number;
  centerLng: number;
}

/** 위·경도 좌표 배열을 대략적인 ㎡ 면적과 미터 상대 좌표로 변환합니다. */
function computePolygonMetrics(
  ring: number[][],
  originLat: number,
  originLng: number
): { areaSqm: number; polygonMeters: Array<{ x: number; y: number }> } {
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);

  const polygonMeters = ring.map(([lng, lat]) => ({
    x: Number(((lng - originLng) * mPerLng).toFixed(2)),
    y: Number(((lat - originLat) * mPerLat).toFixed(2)),
  }));

  let area2 = 0;
  for (let i = 0; i < polygonMeters.length; i++) {
    const j = (i + 1) % polygonMeters.length;
    area2 +=
      polygonMeters[i].x * polygonMeters[j].y -
      polygonMeters[j].x * polygonMeters[i].y;
  }
  const areaSqm = Math.max(1, Math.round(Math.abs(area2) / 2));

  return { areaSqm, polygonMeters };
}

/**
 * 지도 위 특정 좌표(lat, lng)를 클릭했을 때 해당 필지의 지적도·면적·공시지가·용도지역을 즉시 조회합니다.
 */
export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get('lat'));
  const lng = Number(request.nextUrl.searchParams.get('lng'));
  const originLatParam = Number(request.nextUrl.searchParams.get('originLat'));
  const originLngParam = Number(request.nextUrl.searchParams.get('originLng'));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ found: false, error: '유효한 좌표가 아닙니다.' }, { status: 400 });
  }

  const apiKey = process.env.VWORLD_API_KEY?.trim();
  if (!apiKey || apiKey.includes('your_')) {
    return NextResponse.json({ found: false, error: 'VWORLD_API_KEY 미설정' }, { status: 503 });
  }

  const domain = process.env.VWORLD_DOMAIN?.trim() || DEFAULT_DOMAIN;
  const pointFilter = `POINT(${lng.toFixed(7)} ${lat.toFixed(7)})`;

  const parcelParams = new URLSearchParams({
    service: 'data',
    request: 'GetFeature',
    data: 'LP_PA_CBND_BUBUN',
    key: apiKey,
    domain,
    format: 'json',
    geomFilter: pointFilter,
    size: '1',
  });

  const zoneParams = new URLSearchParams({
    service: 'data',
    request: 'GetFeature',
    data: 'LT_C_UQ111',
    key: apiKey,
    domain,
    format: 'json',
    geomFilter: pointFilter,
    size: '5',
  });

  try {
    const [parcelRes, zoneRes] = await Promise.all([
      fetch(`https://api.vworld.kr/req/data?${parcelParams.toString()}`, {
        signal: AbortSignal.timeout(4500),
        cache: 'no-store',
      }),
      fetch(`https://api.vworld.kr/req/data?${zoneParams.toString()}`, {
        signal: AbortSignal.timeout(4500),
        cache: 'no-store',
      }),
    ]);

    const parcelJson = parcelRes.ok
      ? ((await parcelRes.json().catch(() => null)) as {
          response?: {
            status?: string;
            result?: {
              featureCollection?: {
                features?: Array<{
                  properties?: Record<string, unknown>;
                  geometry?: { type?: string; coordinates?: unknown };
                }>;
              };
            };
          };
        } | null)
      : null;

    const feature = parcelJson?.response?.result?.featureCollection?.features?.[0];
    if (!feature) {
      return NextResponse.json({ found: false });
    }

    const props = feature.properties || {};
    const pnu = String(props.pnu || '');
    const jibun = String(props.jibun || '');
    const addr = String(props.addr || jibun || '');
    const jimok = jibun.trim().slice(-1) || '';

    const jigaRaw = Number(props.jiga || 0);
    const officialPricePerSqm =
      Number.isFinite(jigaRaw) && jigaRaw > 0 ? Math.round(jigaRaw) : null;
    const officialPricePerPyeongManwon = officialPricePerSqm
      ? Math.round((officialPricePerSqm * 3.305785) / 10000)
      : null;

    // 폴리곤 좌표 추출 (Polygon / MultiPolygon 대응)
    let rawRing: number[][] = [];
    const geom = feature.geometry;
    if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      rawRing = (geom.coordinates[0] as number[][]) || [];
    } else if (geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      const firstPoly = geom.coordinates[0] as number[][][];
      rawRing = firstPoly?.[0] || [];
    }

    const polygonLatLng: Array<[number, number]> = rawRing.map(([xLng, yLat]) => [
      yLat,
      xLng,
    ]);

    const refLat = Number.isFinite(originLatParam) ? originLatParam : lat;
    const refLng = Number.isFinite(originLngParam) ? originLngParam : lng;
    const { areaSqm: computedSqm, polygonMeters } = computePolygonMetrics(
      rawRing,
      refLat,
      refLng
    );

    const propArea = Number(props.parea || props.area || 0);
    const areaSqm =
      Number.isFinite(propArea) && propArea > 1 ? Math.round(propArea) : computedSqm;
    const areaPyeong = Math.round(areaSqm / 3.305785);

    // 용도지역 추출
    const zoneJson = zoneRes.ok
      ? ((await zoneRes.json().catch(() => null)) as {
          response?: {
            result?: {
              featureCollection?: {
                features?: Array<{ properties?: Record<string, unknown> }>;
              };
            };
          };
        } | null)
      : null;

    const zoneFeatures = zoneJson?.response?.result?.featureCollection?.features || [];
    const landUseZones = Array.from(
      new Set(
        zoneFeatures
          .map((zf) => String(zf.properties?.uname || zf.properties?.uq_nm || '').trim())
          .filter(Boolean)
      )
    );

    const result: ParcelAtPointResult = {
      found: true,
      pnu,
      jibun,
      addr,
      jimok,
      areaSqm,
      areaPyeong,
      officialPricePerSqm,
      officialPricePerPyeongManwon,
      landUseZones,
      polygonLatLng,
      polygonMeters,
      centerLat: lat,
      centerLng: lng,
    };

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { found: false, error: '필지 조회 중 일시적인 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
