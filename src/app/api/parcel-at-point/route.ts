import { NextRequest, NextResponse } from 'next/server';

export const preferredRegion = 'icn1';

const DEFAULT_DOMAIN = 'https://aptsalespoint-fa.vercel.app';

export interface BuildingRegistryInfo {
  status: 'live' | 'empty' | 'not_subscribed';
  bldNm?: string;
  mainPurpsCdNm?: string;
  strctCdNm?: string;
  totAreaSqm?: number | null;
  archAreaSqm?: number | null;
  bcRat?: number | null;
  vlRat?: number | null;
  grndFlrCnt?: number | null;
  ugrndFlrCnt?: number | null;
  useAprDay?: string;
}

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
  regulatoryAlerts?: string[];
  buildingInfo?: BuildingRegistryInfo;
}

/** 19자리 PNU 코드로 건축HUB 건축물대장 표제부(getBrTitleInfo)를 조회합니다. */
async function fetchBuildingRegistryByPnu(
  pnu: string
): Promise<BuildingRegistryInfo> {
  if (!/^\d{19}$/.test(pnu)) {
    return { status: 'empty' };
  }
  const rawKey = process.env.DATA_GO_KR_API_KEY?.trim();
  if (!rawKey || rawKey.includes('your_')) {
    return { status: 'not_subscribed' };
  }
  const encodedKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  const sigunguCd = pnu.slice(0, 5);
  const bjdongCd = pnu.slice(5, 10);
  // PNU 대지구분(1:대지->0, 2:산->1)
  const platGbCd = pnu.slice(10, 11) === '2' ? '1' : '0';
  const bun = pnu.slice(11, 15);
  const ji = pnu.slice(15, 19);

  const url = `https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=${encodedKey}&sigunguCd=${sigunguCd}&bjdongCd=${bjdongCd}&platGbCd=${platGbCd}&bun=${bun}&ji=${ji}&numOfRows=3&pageNo=1&_type=json`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    if (!res.ok) return { status: 'not_subscribed' };
    const text = await res.text();
    if (!text.trim().startsWith('{')) {
      return { status: 'not_subscribed' };
    }
    const json = JSON.parse(text) as {
      OpenAPI_ServiceResponse?: { cmmMsgHeader?: { returnReasonCode?: string } };
      response?: {
        header?: { resultCode?: string };
        body?: {
          items?: {
            item?: Array<Record<string, unknown>> | Record<string, unknown>;
          };
        };
      };
    };

    if (json.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode) {
      return { status: 'not_subscribed' };
    }
    if (json.response?.header?.resultCode && json.response.header.resultCode !== '00') {
      return { status: 'not_subscribed' };
    }

    const rawItem = json.response?.body?.items?.item;
    const list = Array.isArray(rawItem) ? rawItem : rawItem ? [rawItem] : [];
    if (list.length === 0) {
      return { status: 'empty' };
    }

    const row = list[0];
    const numOrNull = (val: unknown) => {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? Number(n.toFixed(1)) : null;
    };
    const rawApr = String(row.useAprDay || '').trim();
    const useAprDay =
      rawApr.length === 8
        ? `${rawApr.slice(0, 4)}-${rawApr.slice(4, 6)}-${rawApr.slice(6, 8)}`
        : rawApr || undefined;

    return {
      status: 'live',
      bldNm: String(row.bldNm || '').trim() || undefined,
      mainPurpsCdNm: String(row.mainPurpsCdNm || '').trim() || undefined,
      strctCdNm: String(row.strctCdNm || '').trim() || undefined,
      totAreaSqm: numOrNull(row.totArea),
      archAreaSqm: numOrNull(row.archArea),
      bcRat: numOrNull(row.bcRat),
      vlRat: numOrNull(row.vlRat),
      grndFlrCnt: numOrNull(row.grndFlrCnt),
      ugrndFlrCnt: numOrNull(row.ugrndFlrCnt),
      useAprDay,
    };
  } catch {
    return { status: 'empty' };
  }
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
    crs: 'EPSG:4326',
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
    crs: 'EPSG:4326',
    key: apiKey,
    domain,
    format: 'json',
    geomFilter: pointFilter,
    size: '5',
  });

  const buildRegParams = (layer: string) =>
    new URLSearchParams({
      service: 'data',
      request: 'GetFeature',
      data: layer,
      crs: 'EPSG:4326',
      key: apiKey,
      domain,
      format: 'json',
      geomFilter: pointFilter,
      size: '3',
    });

  try {
    const [parcelRes, zoneRes, gbRes, waterRes, milRes] = await Promise.all([
      fetch(`https://api.vworld.kr/req/data?${parcelParams.toString()}`, {
        signal: AbortSignal.timeout(4500),
        cache: 'no-store',
      }),
      fetch(`https://api.vworld.kr/req/data?${zoneParams.toString()}`, {
        signal: AbortSignal.timeout(4500),
        cache: 'no-store',
      }),
      fetch(`https://api.vworld.kr/req/data?${buildRegParams('LT_C_UD801').toString()}`, {
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      }).catch(() => null),
      fetch(`https://api.vworld.kr/req/data?${buildRegParams('LT_C_UM710').toString()}`, {
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      }).catch(() => null),
      fetch(`https://api.vworld.kr/req/data?${buildRegParams('LT_C_UO301').toString()}`, {
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      }).catch(() => null),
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
    // 지목 속성 우선 사용 및 지번 끝 숫자가 지목('지목: 4')으로 오표기되는 현상 방지
    const rawJimok = String(props.jimok || '').trim();
    const tailChar = jibun.trim().slice(-1);
    const jimok =
      rawJimok ||
      (/^[대전답과목임광염공장학철도제천구유양수체사종묘잡]$/.test(tailChar) ? tailChar : '');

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

    const hasRegFeature = async (res: Response | null) => {
      if (!res || !res.ok) return false;
      const json = (await res.json().catch(() => null)) as {
        response?: { result?: { featureCollection?: { features?: unknown[] } } };
      } | null;
      return (json?.response?.result?.featureCollection?.features?.length ?? 0) > 0;
    };
    const [hasGb, hasWater, hasMil] = await Promise.all([
      hasRegFeature(gbRes),
      hasRegFeature(waterRes),
      hasRegFeature(milRes),
    ]);
    const regulatoryAlerts: string[] = [];
    if (hasGb) regulatoryAlerts.push('개발제한구역(그린벨트)');
    if (hasWater) regulatoryAlerts.push('상수원보호구역');
    if (hasMil) regulatoryAlerts.push('군사기지·보호구역');

    const buildingInfo = await fetchBuildingRegistryByPnu(pnu);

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
      ...(regulatoryAlerts.length > 0 ? { regulatoryAlerts } : {}),
      buildingInfo,
    };

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { found: false, timeout: true, error: '필지 조회 지연으로 브라우저 직접 조회로 전환합니다.' },
      { status: 200 }
    );
  }
}
