'use client';

import type { NearbyParcelItem } from '@/app/api/nearby-parcels/route';
import type { ParcelAtPointResult } from '@/app/api/parcel-at-point/route';

const DEFAULT_DOMAIN = 'https://aptsalespoint-fa.vercel.app';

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

/**
 * 스크립트 태그 JSONP로 브이월드 API 호출 (Vercel 해외 IP 차단 우회용, 한국 사용자 브라우저 직접 조회)
 */
function fetchJsonp<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const cbName = `__vw_cb_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        (window as unknown as Record<string, unknown>)[cbName] = undefined;
      }
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    (window as unknown as Record<string, unknown>)[cbName] = (data: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}callback=${cbName}`;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    document.head.appendChild(script);
  });
}

function combineRegionAndLot(region: string, lotAddress?: string): string {
  const cleanLot = (lotAddress || '').split(',')[0]?.trim() || '';
  if (!cleanLot) return region;
  const regionTail = region.trim().split(/\s+/).pop() || '';
  const lotHead = cleanLot.split(/\s+/)[0] || '';
  if (regionTail && lotHead && regionTail === lotHead) {
    const rest = cleanLot.slice(lotHead.length).trim();
    return rest ? `${region} ${rest}` : region;
  }
  return `${region} ${cleanLot}`;
}

export async function geocodeVWorldJsonp(
  apiKey: string,
  region: string,
  lotAddress?: string
): Promise<{ lat: number; lng: number } | null> {
  const candidates = Array.from(
    new Set(
      [
        combineRegionAndLot(region, lotAddress),
        region,
        region.trim().split(/\s+/).slice(0, 3).join(' '),
      ].filter(Boolean)
    )
  );

  for (const addr of candidates) {
    // 1) address getCoord (PARCEL / ROAD)
    for (const type of ['PARCEL', 'ROAD']) {
      const params = new URLSearchParams({
        service: 'address',
        request: 'getCoord',
        version: '2.0',
        crs: 'epsg:4326',
        address: addr,
        refine: 'true',
        simple: 'false',
        format: 'json',
        type,
        key: apiKey,
        domain: DEFAULT_DOMAIN,
      });
      const res = await fetchJsonp<{
        response?: {
          status?: string;
          result?: { point?: { x?: string; y?: string } };
        };
      }>(`https://api.vworld.kr/req/address?${params.toString()}`);
      if (res?.response?.status === 'OK' && res.response.result?.point) {
        const lng = Number(res.response.result.point.x);
        const lat = Number(res.response.result.point.y);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng };
        }
      }
    }

    // 2) search API (address/parcel -> place)
    for (const cfg of [
      { type: 'address', category: 'parcel' },
      { type: 'place', category: '' },
    ]) {
      const params = new URLSearchParams({
        service: 'search',
        request: 'search',
        version: '2.0',
        crs: 'EPSG:4326',
        size: '1',
        page: '1',
        query: addr,
        type: cfg.type,
        format: 'json',
        key: apiKey,
        domain: DEFAULT_DOMAIN,
      });
      if (cfg.category) params.set('category', cfg.category);
      const res = await fetchJsonp<{
        response?: {
          status?: string;
          result?: { items?: Array<{ point?: { x?: string; y?: string } }> };
        };
      }>(`https://api.vworld.kr/req/search?${params.toString()}`);
      const pt = res?.response?.result?.items?.[0]?.point;
      if (res?.response?.status === 'OK' && pt) {
        const lng = Number(pt.x);
        const lat = Number(pt.y);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng };
        }
      }
    }
  }

  return null;
}

export async function fetchNearbyParcelsJsonp(
  apiKey: string,
  lat: number,
  lng: number,
  wide: boolean
): Promise<NearbyParcelItem[]> {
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
    domain: DEFAULT_DOMAIN,
    format: 'json',
    geomFilter: boxFilter,
    size: maxSize,
  });

  const json = await fetchJsonp<{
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
  }>(`https://api.vworld.kr/req/data?${params.toString()}`);

  const features = json?.response?.result?.featureCollection?.features || [];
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

  return parcels;
}

function extractRingFromGeometry(geometry?: {
  type?: string;
  coordinates?: unknown;
}): number[][] {
  if (!geometry?.coordinates) return [];
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates[0] as number[][]) || [];
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    const firstPoly = geometry.coordinates[0] as number[][][];
    return firstPoly?.[0] || [];
  }
  return [];
}

/**
 * 지도 클릭 좌표(lat, lng)의 필지 폴리곤·지번·공시지가·용도지역을 브라우저 JSONP로 직접 조회
 * (Vercel 등 서버 리전 504 타임아웃 시 클라이언트 IP로 즉시 우회)
 */
export async function fetchParcelAtPointJsonp(
  apiKey: string,
  lat: number,
  lng: number,
  originLat = lat,
  originLng = lng,
  domain = DEFAULT_DOMAIN
): Promise<ParcelAtPointResult | null> {
  if (!apiKey) return null;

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
  const zoningParams = new URLSearchParams({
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

  const [parcelJson, zoningJson, ...regJsons] = await Promise.all([
    fetchJsonp<{
      response?: {
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: {
                pnu?: string;
                jibun?: string;
                addr?: string;
                jimok?: string;
                pblntf_pclnd?: string | number;
                jiga?: string | number;
              };
              geometry?: { type?: string; coordinates?: unknown };
            }>;
          };
        };
      };
    }>(`https://api.vworld.kr/req/data?${parcelParams.toString()}`, 5000),
    fetchJsonp<{
      response?: {
        result?: {
          featureCollection?: {
            features?: Array<{
              properties?: { uname?: string; mnum?: string };
            }>;
          };
        };
      };
    }>(`https://api.vworld.kr/req/data?${zoningParams.toString()}`, 4000),
    ...(['LT_C_UD801', 'LT_C_UM710', 'LT_C_UO301'] as const).map((layer) => {
      const regParams = new URLSearchParams({
        service: 'data',
        request: 'GetFeature',
        data: layer,
        crs: 'EPSG:4326',
        key: apiKey,
        domain,
        format: 'json',
        geomFilter: pointFilter,
        size: '2',
      });
      return fetchJsonp<{
        response?: {
          result?: {
            featureCollection?: {
              features?: Array<{ properties?: { uname?: string; mnum?: string } }>;
            };
          };
        };
      }>(`https://api.vworld.kr/req/data?${regParams.toString()}`, 3500).catch(() => null);
    }),
  ]);

  const feat = parcelJson?.response?.result?.featureCollection?.features?.[0];
  if (!feat) return null;

  const props = feat.properties || {};
  const ring = extractRingFromGeometry(feat.geometry);
  if (ring.length < 3) return null;

  const metersPerLat = 111320;
  const metersPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);

  const polygonLatLng: Array<[number, number]> = ring.map(([px, py]) => [py, px]);
  const polygonMeters = ring.map(([px, py]) => ({
    x: Number(((px - originLng) * metersPerLng).toFixed(2)),
    y: Number(((py - originLat) * metersPerLat).toFixed(2)),
  }));

  let sum = 0;
  for (let i = 0; i < polygonMeters.length; i++) {
    const j = (i + 1) % polygonMeters.length;
    sum +=
      polygonMeters[i].x * polygonMeters[j].y -
      polygonMeters[j].x * polygonMeters[i].y;
  }
  const areaSqm = Math.round(Math.abs(sum) / 2);
  const areaPyeong = Math.round(areaSqm / 3.3058);

  const rawPrice = Number(props.pblntf_pclnd ?? props.jiga ?? 0);
  const officialPricePerSqm = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : null;
  const officialPricePerPyeongManwon = officialPricePerSqm
    ? Math.round((officialPricePerSqm * 3.3058) / 10000)
    : null;

  const zoningFeatures = zoningJson?.response?.result?.featureCollection?.features || [];
  const regFeatures = regJsons.flatMap(
    (rj) => rj?.response?.result?.featureCollection?.features || []
  );
  const landUseZones = Array.from(
    new Set(
      [...zoningFeatures, ...regFeatures]
        .map((zf) => zf.properties?.uname || zf.properties?.mnum || '')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  const jibun = String(props.jibun || '');
  const lastChar = jibun.trim().slice(-1);
  const jimok =
    props.jimok ||
    (['대', '전', '답', '임', '잡', '창', '공', '도', '천', '구', '제', '학', '철', '수', '유', '묘', '사', '종'].includes(lastChar)
      ? lastChar
      : '');

  return {
    found: true,
    pnu: String(props.pnu || ''),
    jibun,
    addr: String(props.addr || jibun),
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
}
