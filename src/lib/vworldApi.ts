/**
 * 국토교통부 브이월드(V-World) 공간정보 Open API 연동 모듈
 * 1) 지오코더 API: 지번/도로명 주소 -> 정확한 위·경도(GPS) 좌표 변환
 * 2) 2D데이터 API: 해당 좌표의 실제 용도지역(LT_C_UQ111) 조회
 * 3) 검색 API: 반경 내 주요 시설(학교·역·기피시설) 검색 및 Haversine 직선거리(m) 실측
 */

export interface MeasuredFacility {
  name: string;
  category: '학교' | '교통' | '상업·생활' | '기피시설';
  distanceMeters: number;
}

export interface VWorldLandSnapshot {
  /** 좌표 변환된 기준 주소 */
  address: string;
  /** 위도 */
  lat: number;
  /** 경도 */
  lng: number;
  /** 용도지역 목록 (예: 제2종일반주거지역, 자연녹지지역, 계획관리지역) */
  landUseZones: string[];
  /** 인허가 규제구역 경고 목록 (개발제한구역, 상수원보호구역, 군사보호구역 등) */
  regulatoryAlerts: string[];
  /** 개별공시지가 (원/㎡) */
  officialLandPricePerSqm?: number | null;
  /** 개별공시지가 (평당 만원 환산) */
  officialLandPricePerPyeongManwon?: number | null;
  /** 실제 GPS 직선거리(m) 측정 주요 시설 */
  nearbyMeasuredFacilities: MeasuredFacility[];
}

const DEFAULT_DOMAIN = 'https://aptsalespoint-fa.vercel.app';

/** 두 위경도 좌표 간 Haversine 직선거리(m) 계산 */
function calcDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/** 1. 브이월드 지오코더 API로 주소 -> 위경도 변환 */
async function geocodeWithVWorld(
  apiKey: string,
  fullAddress: string
): Promise<{ lat: number; lng: number; refinedAddress: string } | null> {
  for (const type of ['PARCEL', 'ROAD'] as const) {
    try {
      const params = new URLSearchParams({
        service: 'address',
        request: 'getCoord',
        version: '2.0',
        crs: 'epsg:4326',
        address: fullAddress,
        refine: 'true',
        simple: 'false',
        format: 'json',
        type,
        key: apiKey,
        domain: DEFAULT_DOMAIN,
      });

      const res = await fetch(`https://api.vworld.kr/req/address?${params.toString()}`, {
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      });
      if (!res.ok) continue;

      const json = (await res.json()) as {
        response?: {
          status?: string;
          refined?: { text?: string };
          result?: { point?: { x?: string; y?: string } };
        };
      };

      if (json.response?.status === 'OK' && json.response.result?.point) {
        const lng = Number(json.response.result.point.x);
        const lat = Number(json.response.result.point.y);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return {
            lat,
            lng,
            refinedAddress: json.response.refined?.text || fullAddress,
          };
        }
      }
    } catch {
      // 다음 타입 시도
    }
  }
  return null;
}

/** 2. 브이월드 2D데이터 API로 해당 좌표의 용도지역(LT_C_UQ111) 조회 */
async function fetchLandUseZones(
  apiKey: string,
  lat: number,
  lng: number
): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      service: 'data',
      request: 'GetFeature',
      data: 'LT_C_UQ111',
      key: apiKey,
      domain: DEFAULT_DOMAIN,
      format: 'json',
      geomFilter: `POINT(${lng} ${lat})`,
      size: '5',
    });

    const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      response?: {
        status?: string;
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: { uname?: string; ucode?: string };
            }>;
          };
        };
      };
    };

    const features = json.response?.result?.featureCollection?.features || [];
    const names = features
      .map((f) => f.properties?.uname?.trim())
      .filter((n): n is string => Boolean(n));
    return Array.from(new Set(names));
  } catch {
    return [];
  }
}

/** 2-1. 브이월드 2D데이터 API로 핵심 인허가 규제지역(그린벨트·상수원·군사보호) 조회 */
async function fetchRegulatoryZones(
  apiKey: string,
  lat: number,
  lng: number
): Promise<string[]> {
  const layers: Array<{ data: string; label: string }> = [
    { data: 'LT_C_UD801', label: '개발제한구역(그린벨트)' },
    { data: 'LT_C_UM710', label: '상수원보호구역' },
    { data: 'LT_C_UO301', label: '군사기지·시설보호구역' },
  ];

  const checks = await Promise.all(
    layers.map(async (layer) => {
      try {
        const params = new URLSearchParams({
          service: 'data',
          request: 'GetFeature',
          data: layer.data,
          key: apiKey,
          domain: DEFAULT_DOMAIN,
          format: 'json',
          geomFilter: `POINT(${lng} ${lat})`,
          size: '2',
        });
        const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
          signal: AbortSignal.timeout(2500),
          cache: 'no-store',
        });
        if (!res.ok) return null;
        const json = (await res.json()) as {
          response?: {
            status?: string;
            result?: { featureCollection?: { features?: unknown[] } };
          };
        };
        const count = json.response?.result?.featureCollection?.features?.length || 0;
        return count > 0 ? layer.label : null;
      } catch {
        return null;
      }
    })
  );

  return checks.filter((x): x is string => x !== null);
}

/** 2-2. 브이월드 2D데이터 API(연속지적도·공시지가 LP_PA_CBND_BUBUN)로 개별공시지가 조회 */
async function fetchOfficialLandPrice(
  apiKey: string,
  lat: number,
  lng: number
): Promise<{ perSqm: number; perPyeongManwon: number } | null> {
  try {
    const params = new URLSearchParams({
      service: 'data',
      request: 'GetFeature',
      data: 'LP_PA_CBND_BUBUN',
      key: apiKey,
      domain: DEFAULT_DOMAIN,
      format: 'json',
      geomFilter: `POINT(${lng} ${lat})`,
      size: '1',
    });

    const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      response?: {
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: { pblntf_pclnd?: string | number; jiga?: string | number };
            }>;
          };
        };
      };
    };

    const props = json.response?.result?.featureCollection?.features?.[0]?.properties;
    const rawPrice = Number(props?.pblntf_pclnd ?? props?.jiga ?? 0);
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;

    return {
      perSqm: Math.round(rawPrice),
      perPyeongManwon: Math.round((rawPrice * 3.3058) / 10000),
    };
  } catch {
    return null;
  }
}

/** 3. 브이월드 검색 API로 주변 시설 검색 및 직선거리(m) 실측 */
async function searchNearbyFacilities(
  apiKey: string,
  lat: number,
  lng: number
): Promise<MeasuredFacility[]> {
  const queries: Array<{ query: string; category: MeasuredFacility['category'] }> = [
    { query: '초등학교', category: '학교' },
    { query: '역', category: '교통' },
    { query: '하수처리', category: '기피시설' },
    { query: '변전소', category: '기피시설' },
    { query: '마트', category: '상업·생활' },
  ];

  const bboxSize = 0.025; // 약 반경 2.5km 내외
  const bbox = `${lng - bboxSize},${lat - bboxSize},${lng + bboxSize},${lat + bboxSize}`;

  const results = await Promise.all(
    queries.map(async ({ query, category }) => {
      try {
        const params = new URLSearchParams({
          service: 'search',
          request: 'search',
          version: '2.0',
          crs: 'EPSG:4326',
          bbox,
          size: '2',
          page: '1',
          query,
          type: 'place',
          format: 'json',
          errorformat: 'json',
          key: apiKey,
          domain: DEFAULT_DOMAIN,
        });

        const res = await fetch(`https://api.vworld.kr/req/search?${params.toString()}`, {
          signal: AbortSignal.timeout(2800),
          cache: 'no-store',
        });
        if (!res.ok) return [];

        const json = (await res.json()) as {
          response?: {
            status?: string;
            result?: {
              items?: Array<{
                title?: string;
                point?: { x?: string; y?: string };
              }>;
            };
          };
        };

        const items = json.response?.result?.items || [];
        return items
          .map((item) => {
            const px = Number(item.point?.x);
            const py = Number(item.point?.y);
            if (!item.title || !Number.isFinite(px) || !Number.isFinite(py)) return null;
            return {
              name: item.title.replace(/<[^>]+>/g, ''),
              category,
              distanceMeters: calcDistanceMeters(lat, lng, py, px),
            };
          })
          .filter((x): x is MeasuredFacility => x !== null);
      } catch {
        return [];
      }
    })
  );

  return results
    .flat()
    .filter((f) => f.distanceMeters <= 4000)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 8);
}

/**
 * 지역명(+지번)으로 브이월드 좌표, 용도지역, 주변 시설 직선거리(m) 일괄 조회
 */
export async function fetchVWorldLandSnapshot(
  region: string,
  lotAddress?: string
): Promise<VWorldLandSnapshot | null> {
  const apiKey = process.env.VWORLD_API_KEY;
  if (!apiKey) return null;

  const targetAddress = lotAddress ? `${region} ${lotAddress}` : region;
  let geo = await geocodeWithVWorld(apiKey, targetAddress);
  if (!geo && lotAddress) {
    geo = await geocodeWithVWorld(apiKey, region);
  }
  if (!geo) return null;

  const [landUseZones, regulatoryAlerts, landPrice, nearbyMeasuredFacilities] = await Promise.all([
    fetchLandUseZones(apiKey, geo.lat, geo.lng),
    fetchRegulatoryZones(apiKey, geo.lat, geo.lng),
    fetchOfficialLandPrice(apiKey, geo.lat, geo.lng),
    searchNearbyFacilities(apiKey, geo.lat, geo.lng),
  ]);

  return {
    address: geo.refinedAddress,
    lat: Number(geo.lat.toFixed(6)),
    lng: Number(geo.lng.toFixed(6)),
    landUseZones,
    regulatoryAlerts,
    officialLandPricePerSqm: landPrice?.perSqm ?? null,
    officialLandPricePerPyeongManwon: landPrice?.perPyeongManwon ?? null,
    nearbyMeasuredFacilities,
  };
}
