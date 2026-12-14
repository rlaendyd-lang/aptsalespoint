import { NextRequest, NextResponse } from 'next/server';
import { encryptPayload } from '@/lib/payloadCipher';

export const preferredRegion = 'icn1';

export interface NearbyParcelItem {
  pnu: string;
  jibun: string;
  polygonMeters: Array<{ x: number; y: number }>;
  areaSqm: number;
  officialPricePerPyeongManwon: number | null;
  /** 도로·하천·구거·공원·묘지 등 개발 불가 지목 제외 여부 */
  isDevelopable: boolean;
  /** 개발 불가 사유 (예: 도로, 하천, 공원 등) */
  ineligibleReason?: string;
}

const INELIGIBLE_JIMOK_MAP: Record<string, string> = {
  도: '도로',
  천: '하천',
  구: '구거(수로)',
  제: '제방',
  공: '공원',
  학: '학교용지',
  철: '철도용지',
  수: '수도용지',
  유: '유지·유원지',
  묘: '묘지',
  사: '사적지',
  종: '종교용지',
};

function checkParcelDevelopability(jibun: string): {
  isDevelopable: boolean;
  ineligibleReason?: string;
} {
  const trimmed = jibun.trim();
  const lastChar = trimmed.slice(-1);
  if (INELIGIBLE_JIMOK_MAP[lastChar]) {
    return {
      isDevelopable: false,
      ineligibleReason: INELIGIBLE_JIMOK_MAP[lastChar],
    };
  }
  return { isDevelopable: true };
}

const DEFAULT_DOMAIN = 'https://aptsalespoint-fa.vercel.app';

/**
 * 기준 좌표(lat, lng) 반경 약 150m 내 인접 필지 목록을 브이월드 연속지적도에서 일괄 조회
 */
export async function GET(request: NextRequest) {
  const latStr = request.nextUrl.searchParams.get('lat');
  const lngStr = request.nextUrl.searchParams.get('lng');
  const wide = request.nextUrl.searchParams.get('wide') === '1';

  const apiKey = process.env.VWORLD_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'VWORLD_API_KEY가 설정되지 않았습니다.' }, { status: 503 });
  }

  const lat = latStr ? Number(latStr) : NaN;
  const lng = lngStr ? Number(lngStr) : NaN;

  const domain = process.env.VWORLD_DOMAIN?.trim() || DEFAULT_DOMAIN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(encryptPayload({ parcels: [], fallbackKey: apiKey, vworldDomain: domain }));
  }

  try {
    // 대단지·공장·데이터센터(wide=1)는 약 ±240m(최대 100필지), 일반은 약 ±130m(45필지)
    const dLng = wide ? 0.0028 : 0.0015;
    const dLat = wide ? 0.0022 : 0.0012;
    const maxSize = wide ? '100' : '45';
    const boxFilter = `BOX(${(lng - dLng).toFixed(6)},${(lat - dLat).toFixed(6)},${(
      lng + dLng
    ).toFixed(6)},${(lat + dLat).toFixed(6)})`;

    const params = new URLSearchParams({
      service: 'data',
      request: 'GetFeature',
      data: 'LP_PA_CBND_BUBUN',
      crs: 'EPSG:4326',
      key: apiKey,
      domain,
      format: 'json',
      geomFilter: boxFilter,
      size: maxSize,
    });

    const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
      signal: AbortSignal.timeout(6500),
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json(encryptPayload({ parcels: [], fallbackKey: apiKey, vworldDomain: domain }));
    }

    const json = (await res.json()) as {
      response?: {
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: {
                pnu?: string;
                jibun?: string;
                pblntf_pclnd?: string | number;
                jiga?: string | number;
              };
              geometry?: {
                type?: string;
                coordinates?: unknown;
              };
            }>;
          };
        };
      };
    };

    const features = json.response?.result?.featureCollection?.features || [];
    const metersPerLat = 111320;
    const metersPerLng = 111320 * Math.cos((lat * Math.PI) / 180);

    const parcels: NearbyParcelItem[] = [];
    const seenPnu = new Set<string>();

    for (let idx = 0; idx < features.length; idx++) {
      const f = features[idx];
      const props = f.properties || {};
      const pnu = String(props.pnu || `parcel_${idx}`);
      if (seenPnu.has(pnu)) continue;
      seenPnu.add(pnu);

      let ring: number[][] = [];
      if (f.geometry?.type === 'Polygon' && Array.isArray(f.geometry.coordinates)) {
        ring = (f.geometry.coordinates[0] as number[][]) || [];
      } else if (f.geometry?.type === 'MultiPolygon' && Array.isArray(f.geometry.coordinates)) {
        const firstPoly = f.geometry.coordinates[0] as number[][][];
        ring = firstPoly?.[0] || [];
      }
      if (ring.length < 3) continue;

      const pts = ring.map(([px, py]) => ({
        x: Number(((px - lng) * metersPerLng).toFixed(2)),
        y: Number(((py - lat) * metersPerLat).toFixed(2)),
      }));

      let sum = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
      }
      const areaSqm = Math.round(Math.abs(sum) / 2);
      if (areaSqm < 20) continue;

      const rawPrice = Number(props.pblntf_pclnd ?? props.jiga ?? 0);
      const officialPricePerPyeongManwon =
        Number.isFinite(rawPrice) && rawPrice > 0
          ? Math.round((rawPrice * 3.3058) / 10000)
          : null;

      const jibunStr = String(props.jibun || `필지 ${idx + 1}`);
      const devCheck = checkParcelDevelopability(jibunStr);

      parcels.push({
        pnu,
        jibun: jibunStr,
        polygonMeters: pts,
        areaSqm,
        officialPricePerPyeongManwon,
        isDevelopable: devCheck.isDevelopable,
        ineligibleReason: devCheck.ineligibleReason,
      });
    }

    return NextResponse.json(
      encryptPayload({
        parcels,
        fallbackKey: apiKey,
        vworldDomain: domain,
      })
    );
  } catch {
    return NextResponse.json(encryptPayload({ parcels: [], fallbackKey: apiKey, vworldDomain: domain }));
  }
}
