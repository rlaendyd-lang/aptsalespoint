import { calcIcDistanceWeight, HighwayIcPoint } from '@/lib/highwayIcScoring';
import { findNearbyPlannedHighwayICs } from '@/lib/plannedHighwayIcs';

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
  /** 지도 마커 및 버퍼 시각화용 위·경도 */
  lat?: number;
  lng?: number;
  /** 지하화·옥내화·공원화 등 친환경 완화 처리된 기피시설 여부 */
  mitigated?: boolean;
}

export interface UrbanPlanSummary {
  /** 지구단위계획구역 고시 건수 (반경 약 700m) */
  districtUnitPlanCount: number;
  /** 미집행(신설 예정) 도로·교통시설 고시 건수 */
  unexecutedRoadCount: number;
  /** 미집행(신설 예정) 학교·공공시설 고시 건수 */
  unexecutedSchoolPublicCount: number;
  /** 미집행(신설 예정) 공원·녹지 고시 건수 */
  unexecutedParkCount: number;
  /** 대표 고시 시설명 (예: ['지구단위계획구역', '중학교(미집행)', '소로1류(미집행)']) */
  highlights: string[];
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
  /** 브이월드 연속지적도 실제 필지 경계 좌표 (미터 단위 상대 좌표) */
  parcelPolygonMeters?: Array<{ x: number; y: number }>;
  /** 다필지 합필 시 각 필지별 경계 좌표 배열 */
  parcelPolygonsMeters?: Array<Array<{ x: number; y: number }>>;
  /** 지적도 폴리곤 계산 면적 (㎡) */
  parcelAreaSqm?: number | null;
  /** 실제 GPS 직선거리(m) 측정 주요 시설 */
  nearbyMeasuredFacilities: MeasuredFacility[];
  /** 반경 약 10km 내 GIS 실측 고속도로 IC·JC 핀 및 거리별 가중치 목록 */
  highwayICs?: HighwayIcPoint[];
  /** 브이월드 법정동 5자리 코드 (건축HUB 인허가 조회용) */
  bjdongCd?: string;
  /** 브이월드 행정동 10자리 코드 (행안부 인구·세대현황 조회용) */
  admmCd?: string;
  /** 정부 도시계획시설(도로·학교·공원) 및 지구단위계획구역 고시 실측 요약 */
  urbanPlanSummary?: UrbanPlanSummary;
}

const DEFAULT_DOMAIN = 'https://aptsalespoint-fa.vercel.app';

/** 서버 환경변수 VWORLD_DOMAIN 우선 적용 헬퍼 */
function getVworldDomain(): string {
  return process.env.VWORLD_DOMAIN?.trim() || DEFAULT_DOMAIN;
}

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
): Promise<{
  lat: number;
  lng: number;
  refinedAddress: string;
  bjdongCd?: string;
  admmCd?: string;
} | null> {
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
        domain: getVworldDomain(),
      });

      const res = await fetch(`https://api.vworld.kr/req/address?${params.toString()}`, {
        signal: AbortSignal.timeout(3500),
        cache: 'no-store',
      });
      if (!res.ok) continue;

      const json = (await res.json()) as {
        response?: {
          status?: string;
          refined?: {
            text?: string;
            structure?: { level4LC?: string; level4AC?: string };
          };
          result?: { point?: { x?: string; y?: string } };
        };
      };

      if (json.response?.status === 'OK' && json.response.result?.point) {
        const lng = Number(json.response.result.point.x);
        const lat = Number(json.response.result.point.y);
        const lc = json.response.refined?.structure?.level4LC || '';
        const ac = json.response.refined?.structure?.level4AC || '';
        const bjdongCd = lc.length >= 10 ? lc.slice(5, 10) : undefined;
        const admmCd = ac.length >= 10 ? ac.slice(0, 10) : undefined;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return {
            lat,
            lng,
            refinedAddress: json.response.refined?.text || fullAddress,
            bjdongCd,
            admmCd,
          };
        }
      }
    } catch {
      // 다음 타입 시도
    }
  }

  // getCoord 실패 시 V-World Search API(지번 -> 장소/행정구역명)로 2차·3차 좌표 조회
  for (const searchCfg of [
    { type: 'address', category: 'parcel' },
    { type: 'place', category: '' },
  ]) {
    try {
      const params = new URLSearchParams({
        service: 'search',
        request: 'search',
        version: '2.0',
        crs: 'EPSG:4326',
        size: '1',
        page: '1',
        query: fullAddress,
        type: searchCfg.type,
        format: 'json',
        key: apiKey,
        domain: getVworldDomain(),
      });
      if (searchCfg.category) {
        params.set('category', searchCfg.category);
      }

      const res = await fetch(`https://api.vworld.kr/req/search?${params.toString()}`, {
        signal: AbortSignal.timeout(3500),
        cache: 'no-store',
      });
      if (!res.ok) continue;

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

      const item = json.response?.result?.items?.[0];
      if (json.response?.status === 'OK' && item?.point) {
        const lng = Number(item.point.x);
        const lat = Number(item.point.y);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return {
            lat,
            lng,
            refinedAddress: item.title || fullAddress,
          };
        }
      }
    } catch {
      // 다음 검색 시도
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
      crs: 'EPSG:4326',
      key: apiKey,
      domain: getVworldDomain(),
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
    { data: 'LT_C_UPISUQ171', label: '개발행위허가제한지역' },
    { data: 'LT_C_UPISUQ175', label: '토지거래허가구역' },
  ];

  const checks = await Promise.all(
    layers.map(async (layer) => {
      try {
        const params = new URLSearchParams({
          service: 'data',
          request: 'GetFeature',
          data: layer.data,
          crs: 'EPSG:4326',
          key: apiKey,
          domain: getVworldDomain(),
          format: 'json',
          geomFilter: `POINT(${lng} ${lat})`,
          size: '2',
        });
        const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
          signal: AbortSignal.timeout(3500),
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

/** 2-2. 브이월드 2D데이터 API(연속지적도·공시지가 LP_PA_CBND_BUBUN)로 개별공시지가 + 실제 땅 모양 폴리곤 조회 */
async function fetchOfficialLandPriceAndPolygon(
  apiKey: string,
  lat: number,
  lng: number,
  originLat = lat,
  originLng = lng
): Promise<{
  perSqm: number | null;
  perPyeongManwon: number | null;
  polygonMeters?: Array<{ x: number; y: number }>;
  areaSqm?: number | null;
} | null> {
  try {
    const params = new URLSearchParams({
      service: 'data',
      request: 'GetFeature',
      data: 'LP_PA_CBND_BUBUN',
      crs: 'EPSG:4326',
      key: apiKey,
      domain: getVworldDomain(),
      format: 'json',
      geomFilter: `POINT(${lng} ${lat})`,
      size: '1',
    });

    const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      response?: {
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: { pblntf_pclnd?: string | number; jiga?: string | number };
              geometry?: {
                type?: string;
                coordinates?: unknown;
              };
            }>;
          };
        };
      };
    };

    const feature = json.response?.result?.featureCollection?.features?.[0];
    if (!feature) return null;

    const props = feature.properties;
    const rawPrice = Number(props?.pblntf_pclnd ?? props?.jiga ?? 0);
    const hasPrice = Number.isFinite(rawPrice) && rawPrice > 0;

    // Polygon / MultiPolygon 외곽 링 추출 후 공통 기준점(originLat, originLng) 대비 미터 단위 상대 좌표 변환
    let ring: number[][] = [];
    const geom = feature.geometry;
    if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      ring = (geom.coordinates[0] as number[][]) || [];
    } else if (geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      const firstPoly = geom.coordinates[0] as number[][][];
      ring = firstPoly?.[0] || [];
    }

    let polygonMeters: Array<{ x: number; y: number }> | undefined;
    let areaSqm: number | null = null;

    if (ring.length >= 3) {
      const metersPerLat = 111320;
      const metersPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);
      const pts = ring.map(([px, py]) => ({
        x: Number(((px - originLng) * metersPerLng).toFixed(2)),
        y: Number(((py - originLat) * metersPerLat).toFixed(2)),
      }));

      // Shoelace 공식으로 실제 대지 면적(㎡) 계산
      let sum = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
      }
      areaSqm = Math.round(Math.abs(sum) / 2);
      polygonMeters = pts;
    }

    return {
      perSqm: hasPrice ? Math.round(rawPrice) : null,
      perPyeongManwon: hasPrice ? Math.round((rawPrice * 3.3058) / 10000) : null,
      polygonMeters,
      areaSqm,
    };
  } catch {
    return null;
  }
}

/** 3. 브이월드 검색 API로 주변 시설 검색 및 직선거리(m) 실측 (선호시설·기피시설 분리 병합) */
async function searchNearbyFacilities(
  apiKey: string,
  lat: number,
  lng: number
): Promise<MeasuredFacility[]> {
  const queries: Array<{ query: string; category: MeasuredFacility['category'] }> = [
    { query: '초등학교', category: '학교' },
    { query: '역', category: '교통' },
    { query: 'IC', category: '교통' },
    { query: '마트', category: '상업·생활' },
    { query: '종합병원', category: '상업·생활' },
    { query: '공원', category: '상업·생활' },
    { query: '하수처리', category: '기피시설' },
    { query: '변전소', category: '기피시설' },
    { query: '소각장', category: '기피시설' },
    { query: '폐기물', category: '기피시설' },
    { query: '추모공원', category: '기피시설' },
    { query: '화장장', category: '기피시설' },
    { query: '교도소', category: '기피시설' },
    { query: '레미콘', category: '기피시설' },
  ];

  // 일반 상업·광고·스팸 상호 및 교통/기피시설 오탐 방지 필터
  const GLOBAL_SPAM_NOISE_REGEX =
    /(공인중개사|부동산|중개사무소|가변전광판|전광판|미정차|유품정리|고독사|쓰레기집|상담전화|가정생활이사|출장청소|특수청소|상조|꽃배달)/;
  const NOISE_COMPANY_REGEX =
    /(주식회사|㈜|엔지니어링|컨설팅|운반|수집|대리점|빌딩|사무소|상사|용역|철거|청소|상담|센터|마트|편의점|약국|식당|카페)/;
  const MITIGATED_FACILITY_REGEX = /(물재생센터|자원회수|지하|옥내|마루공원|친환경|수목장)/;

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
          size: category === '기피시설' ? '5' : '2',
          page: '1',
          query,
          type: 'place',
          format: 'json',
          errorformat: 'json',
          key: apiKey,
          domain: getVworldDomain(),
        });

        const res = await fetch(`https://api.vworld.kr/req/search?${params.toString()}`, {
          signal: AbortSignal.timeout(3200),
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
          .map((item): MeasuredFacility | null => {
            const px = Number(item.point?.x);
            const py = Number(item.point?.y);
            if (!item.title || !Number.isFinite(px) || !Number.isFinite(py)) return null;
            const cleanName = item.title.replace(/<[^>]+>/g, '').trim();
            if (GLOBAL_SPAM_NOISE_REGEX.test(cleanName)) {
              return null;
            }
            if (query === '역' && !/(역(\s|$|\(|\d|출구|광장|선|호|환승)|역사$)/.test(cleanName)) {
              return null;
            }
            if (category === '기피시설' && (NOISE_COMPANY_REGEX.test(cleanName) || cleanName.length > 24)) {
              return null;
            }
            return {
              name: cleanName,
              category,
              distanceMeters: calcDistanceMeters(lat, lng, py, px),
              lat: py,
              lng: px,
              ...(category === '기피시설' && MITIGATED_FACILITY_REGEX.test(cleanName)
                ? { mitigated: true }
                : {}),
            };
          })
          .filter((x): x is MeasuredFacility => x !== null);
      } catch {
        return [];
      }
    })
  );

  const uniqueMap = new Map<string, MeasuredFacility>();
  for (const item of results.flat()) {
    if (item.distanceMeters > 4000) continue;
    const key = `${item.category}:${item.name}`;
    const existing = uniqueMap.get(key);
    if (!existing || item.distanceMeters < existing.distanceMeters) {
      uniqueMap.set(key, item);
    }
  }

  // 선호·생활시설(최대 9건)과 기피시설(반경 2km 내 최대 4건)을 분리 병합해 도심지 기피시설 증발 방지
  const allUnique = Array.from(uniqueMap.values()).sort(
    (a, b) => a.distanceMeters - b.distanceMeters
  );
  const preferred = allUnique.filter((i) => i.category !== '기피시설').slice(0, 9);
  const nimby = allUnique
    .filter((i) => i.category === '기피시설' && i.distanceMeters <= 2000)
    .slice(0, 4);

  return [...preferred, ...nimby].sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** 3-1. 브이월드 GIS 검색 API로 반경 약 10km 내 전국 고속도로 IC·나들목 좌표 전수 실측 */
async function searchNearbyHighwayICs(
  apiKey: string,
  lat: number,
  lng: number
): Promise<HighwayIcPoint[]> {
  const bboxSize = 0.09; // 약 반경 10km 내외
  const bbox = `${lng - bboxSize},${lat - bboxSize},${lng + bboxSize},${lat + bboxSize}`;
  const icKeywords = ['IC', '나들목', 'TG', 'JC', '분기점'];

  const IC_VALID_REGEX = /(?:[가-힣0-9]IC|나들목|TG|요금소|JC|분기점)(?:\s*\([^)]*\))?$/i;
  const IC_NOISE_REGEX =
    /(카드|반도체|모텔|호텔|주유소|휴게소|정비|카센터|식당|카페|병원|약국|마트|부동산|공인중개|빌딩|아파트|오피스텔|주차장|세차|충전소)/;

  const rawLists = await Promise.all(
    icKeywords.map(async (query) => {
      try {
        const params = new URLSearchParams({
          service: 'search',
          request: 'search',
          version: '2.0',
          crs: 'EPSG:4326',
          bbox,
          size: '15',
          page: '1',
          query,
          type: 'place',
          format: 'json',
          errorformat: 'json',
          key: apiKey,
          domain: getVworldDomain(),
        });
        const res = await fetch(`https://api.vworld.kr/req/search?${params.toString()}`, {
          signal: AbortSignal.timeout(3200),
          cache: 'no-store',
        });
        if (!res.ok) return [];
        const json = (await res.json()) as {
          response?: {
            result?: {
              items?: Array<{
                title?: string;
                category?: string;
                point?: { x?: string; y?: string };
              }>;
            };
          };
        };
        const items = json.response?.result?.items || [];
        return items
          .map((item): HighwayIcPoint | null => {
            const px = Number(item.point?.x);
            const py = Number(item.point?.y);
            const cleanName = (item.title || '').replace(/<[^>]+>/g, '').trim();
            if (!cleanName || !Number.isFinite(px) || !Number.isFinite(py)) return null;
            // 고유 지명 없이 '나들목', 'IC' 등 일반명사만 있는 항목은 지도 라벨 혼선 방지를 위해 제외
            if (
              /^(?:고속도로)?\s*(?:나들목|IC|TG|요금소|JC|분기점)(?:\s*\([^)]*\))?$/i.test(
                cleanName
              )
            ) {
              return null;
            }
            if (IC_NOISE_REGEX.test(cleanName)) return null;
            // 명칭 끝이 IC/나들목/TG/JC이거나 카테고리/명칭에 고속도로가 포함된 실제 출입시설만 허용
            if (!IC_VALID_REGEX.test(cleanName) && !/고속도로/.test(cleanName)) return null;
            const distanceMeters = calcDistanceMeters(lat, lng, py, px);
            if (distanceMeters > 12000) return null;
            const { tier, weightScore } = calcIcDistanceWeight(distanceMeters);
            return {
              name: cleanName,
              lat: Number(py.toFixed(6)),
              lng: Number(px.toFixed(6)),
              distanceMeters,
              distanceTier: tier,
              weightScore,
              status: 'open',
            } as HighwayIcPoint;
          })
          .filter((x): x is HighwayIcPoint => x !== null);
      } catch {
        return [];
      }
    })
  );

  // 동일 IC 명칭 또는 반경 150m 이내 중복 좌표 병합
  const dedup = new Map<string, HighwayIcPoint>();
  for (const item of rawLists.flat()) {
    const normName = item.name.replace(/\s+/g, '').replace(/(요금소|TG)$/i, 'IC');
    const prevByName = dedup.get(normName);
    if (prevByName) {
      if (item.distanceMeters < prevByName.distanceMeters) {
        dedup.set(normName, item);
      }
      continue;
    }
    let mergedByCoord = false;
    for (const [k, existing] of dedup.entries()) {
      const gapMeters = calcDistanceMeters(existing.lat, existing.lng, item.lat, item.lng);
      if (gapMeters <= 150) {
        if (item.distanceMeters < existing.distanceMeters) {
          dedup.delete(k);
          dedup.set(normName, item);
        }
        mergedByCoord = true;
        break;
      }
    }
    if (!mergedByCoord) {
      dedup.set(normName, item);
    }
  }

  const openIcs = Array.from(dedup.values())
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 10);

  // 개통 예정 고속도로 IC(반경 12km 이내) 병행 조회 (기존 개통 IC와 300m 이내 중복 제외)
  const plannedRaw = await findNearbyPlannedHighwayICs(lat, lng, (hint) =>
    geocodeWithVWorld(apiKey, hint)
  ).catch(() => []);
  const plannedIcs = plannedRaw.filter(
    (p) => !openIcs.some((o) => calcDistanceMeters(o.lat, o.lng, p.lat, p.lng) <= 300)
  );

  return [...openIcs, ...plannedIcs].sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * 지역명(+단일 또는 쉼표 구분 다필지 지번)으로 브이월드 좌표, 용도지역, 공시지가, 폴리곤, 직선거리(m) 일괄 조회
 */
export async function fetchVWorldLandSnapshot(
  region: string,
  lotAddress?: string
): Promise<VWorldLandSnapshot | null> {
  const apiKey = process.env.VWORLD_API_KEY;
  if (!apiKey) return null;

  // 쉼표(,)로 구분된 다필지 지번 파싱 (최대 5개, "외 N필지" 표기 제거)
  const rawLots = lotAddress
    ? lotAddress
        .split(',')
        .map((s) => s.replace(/\s*외\s*\d+\s*필지.*$/, '').trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];

  // 첫 지번에 리/동 이름이 있으면 뒤 지번 숫자만 입력해도 자동 상속 (예: "칠곡리 285, 286")
  const firstParts = rawLots[0]?.split(/\s+/) || [];
  const prefixRi = firstParts.length >= 2 ? firstParts.slice(0, -1).join(' ') : '';
  const expandedLots = rawLots.map((lot, idx) => {
    if (idx > 0 && prefixRi && /^[0-9-]+$/.test(lot)) {
      return `${prefixRi} ${lot}`;
    }
    return lot;
  });

  // region 끝 토큰(예: "용두리")과 lot 앞 토큰(예: "용두리 755")이 중복되지 않도록 결합
  const combineAddress = (baseRegion: string, lotStr?: string) => {
    if (!lotStr) return baseRegion;
    const regionTail = baseRegion.trim().split(/\s+/).pop() || '';
    const lotHead = lotStr.trim().split(/\s+/)[0] || '';
    if (regionTail && lotHead && regionTail === lotHead) {
      const rest = lotStr.trim().slice(lotHead.length).trim();
      return rest ? `${baseRegion} ${rest}` : baseRegion;
    }
    return `${baseRegion} ${lotStr}`;
  };

  const primaryAddress = expandedLots[0] ? combineAddress(region, expandedLots[0]) : region;
  let geo = await geocodeWithVWorld(apiKey, primaryAddress);
  if (!geo && expandedLots.length > 0) {
    geo = await geocodeWithVWorld(apiKey, region);
  }
  if (!geo) {
    // 읍·면·리 단위 검색이 실패하면 상위 시/군/구 단위(앞 2~3토큰)로 fallback
    const tokens = region.trim().split(/\s+/);
    if (tokens.length >= 3) {
      geo = await geocodeWithVWorld(apiKey, tokens.slice(0, 3).join(' '));
    }
  }
  if (!geo) return null;

  const extraLotGeos =
    expandedLots.length > 1
      ? await Promise.all(
          expandedLots
            .slice(1)
            .map((lot) => geocodeWithVWorld(apiKey, combineAddress(region, lot)))
        )
      : [];

  const [
    landUseZones,
    regulatoryAlerts,
    primaryLandData,
    extraLandDatas,
    nearbyMeasuredFacilities,
    highwayICs,
    urbanPlanSummary,
  ] = await Promise.all([
    fetchLandUseZones(apiKey, geo.lat, geo.lng),
    fetchRegulatoryZones(apiKey, geo.lat, geo.lng),
    fetchOfficialLandPriceAndPolygon(apiKey, geo.lat, geo.lng, geo.lat, geo.lng),
    Promise.all(
      extraLotGeos.map((g) =>
        g
          ? Promise.all([
              fetchOfficialLandPriceAndPolygon(apiKey, g.lat, g.lng, geo.lat, geo.lng),
              fetchLandUseZones(apiKey, g.lat, g.lng),
              fetchRegulatoryZones(apiKey, g.lat, g.lng),
            ]).then(([land, zones, regs]) => ({ land, zones, regs }))
          : Promise.resolve(null)
      )
    ),
    searchNearbyFacilities(apiKey, geo.lat, geo.lng),
    searchNearbyHighwayICs(apiKey, geo.lat, geo.lng),
    fetchUrbanPlanSummary(apiKey, geo.lat, geo.lng),
  ]);

  const allPolygons: Array<Array<{ x: number; y: number }>> = [];
  if (primaryLandData?.polygonMeters) {
    allPolygons.push(primaryLandData.polygonMeters);
  }
  let totalAreaSqm = primaryLandData?.areaSqm || 0;
  const mergedZones = new Set<string>(landUseZones);
  const mergedAlerts = new Set<string>(regulatoryAlerts);
  const priceSamples: number[] = [];
  if (primaryLandData?.perPyeongManwon) priceSamples.push(primaryLandData.perPyeongManwon);

  for (const ex of extraLandDatas) {
    if (!ex) continue;
    if (ex.land?.polygonMeters) {
      allPolygons.push(ex.land.polygonMeters);
      totalAreaSqm += ex.land.areaSqm || 0;
    }
    if (ex.land?.perPyeongManwon) priceSamples.push(ex.land.perPyeongManwon);
    for (const z of ex.zones || []) mergedZones.add(z);
    for (const r of ex.regs || []) mergedAlerts.add(r);
  }
  const avgOfficialPerPyeong =
    priceSamples.length > 0
      ? Math.round(priceSamples.reduce((a, b) => a + b, 0) / priceSamples.length)
      : null;

  return {
    address:
      expandedLots.length > 1
        ? `${geo.refinedAddress} 외 ${expandedLots.length - 1}필지 합필`
        : geo.refinedAddress,
    lat: Number(geo.lat.toFixed(6)),
    lng: Number(geo.lng.toFixed(6)),
    landUseZones: Array.from(mergedZones),
    regulatoryAlerts: Array.from(mergedAlerts),
    officialLandPricePerSqm: primaryLandData?.perSqm ?? null,
    officialLandPricePerPyeongManwon: avgOfficialPerPyeong,
    parcelPolygonMeters: primaryLandData?.polygonMeters,
    parcelPolygonsMeters: allPolygons.length > 0 ? allPolygons : undefined,
    parcelAreaSqm: totalAreaSqm > 0 ? totalAreaSqm : null,
    nearbyMeasuredFacilities,
    highwayICs,
    bjdongCd: geo.bjdongCd,
    admmCd: geo.admmCd,
    urbanPlanSummary,
  };
}

/**
 * 5. 브이월드 도시계획시설(도로·교통·공원·학교) 및 지구단위계획구역 고시 실측 조회
 */
async function fetchUrbanPlanSummary(
  apiKey: string,
  lat: number,
  lng: number
): Promise<UrbanPlanSummary | undefined> {
  try {
    const boxFilter = `BOX(${(lng - 0.007).toFixed(5)},${(lat - 0.0055).toFixed(5)},${(
      lng + 0.007
    ).toFixed(5)},${(lat + 0.0055).toFixed(5)})`;

    const queryLayer = async (layer: string) => {
      const params = new URLSearchParams({
        service: 'data',
        request: 'GetFeature',
        data: layer,
        crs: 'EPSG:4326',
        key: apiKey,
        domain: getVworldDomain(),
        format: 'json',
        geomFilter: boxFilter,
        size: '25',
      });
      const res = await fetch(`https://api.vworld.kr/req/data?${params.toString()}`, {
        signal: AbortSignal.timeout(3500),
        cache: 'no-store',
      });
      if (!res.ok) return { total: 0, items: [] as Array<{ dgm_nm?: string; exc_nam?: string }> };
      const json = (await res.json()) as {
        response?: {
          record?: { total?: string };
          result?: {
            featureCollection?: {
              features?: Array<{ properties?: { dgm_nm?: string; exc_nam?: string } }>;
            };
          };
        };
      };
      const total = Number(json.response?.record?.total || 0) || 0;
      const items = (json.response?.result?.featureCollection?.features || []).map(
        (f) => f.properties || {}
      );
      return { total, items };
    };

    const [roadRes, transitRes, parkRes, schoolRes, districtRes] = await Promise.all([
      queryLayer('LT_C_UPISUQ151'),
      queryLayer('LT_C_UPISUQ152'),
      queryLayer('LT_C_UPISUQ153'),
      queryLayer('LT_C_UPISUQ155'),
      queryLayer('LT_C_UPISUQ161'),
    ]);

    const unexecutedRoadCount =
      roadRes.items.filter((i) => (i.exc_nam || '').includes('미집행')).length +
      transitRes.items.filter((i) => (i.exc_nam || '').includes('미집행')).length;
    const unexecutedSchoolPublicCount = schoolRes.items.filter((i) =>
      (i.exc_nam || '').includes('미집행')
    ).length;
    const unexecutedParkCount = parkRes.items.filter((i) =>
      (i.exc_nam || '').includes('미집행')
    ).length;
    const districtUnitPlanCount = districtRes.total;

    const highlights: string[] = [];
    if (districtUnitPlanCount > 0) {
      highlights.push(`지구단위계획구역(${districtUnitPlanCount}건)`);
    }
    if (unexecutedSchoolPublicCount > 0) {
      const sampleName =
        schoolRes.items.find((i) => (i.exc_nam || '').includes('미집행'))?.dgm_nm || '학교·공공시설';
      highlights.push(`도시계획시설(미집행·고시확인) ${sampleName}(${unexecutedSchoolPublicCount}건)`);
    }
    if (unexecutedRoadCount > 0) {
      const sampleRoad =
        roadRes.items.find((i) => (i.exc_nam || '').includes('미집행'))?.dgm_nm || '도시계획도로';
      highlights.push(`도시계획시설(미집행·고시확인) ${sampleRoad}(${unexecutedRoadCount}건)`);
    }
    if (unexecutedParkCount > 0) {
      highlights.push(`도시계획시설(미집행·고시확인) 공원·녹지(${unexecutedParkCount}건)`);
    }

    if (
      districtUnitPlanCount === 0 &&
      unexecutedRoadCount === 0 &&
      unexecutedSchoolPublicCount === 0 &&
      unexecutedParkCount === 0
    ) {
      return undefined;
    }

    return {
      districtUnitPlanCount,
      unexecutedRoadCount,
      unexecutedSchoolPublicCount,
      unexecutedParkCount,
      highlights,
    };
  } catch {
    return undefined;
  }
}
