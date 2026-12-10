'use client';

import type { NearbyParcelItem } from '@/app/api/nearby-parcels/route';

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
  const parts = jibun.trim().split(/\s+/);
  const lastToken = parts[parts.length - 1] || '';
  if (lastToken.length === 1 && INELIGIBLE_JIMOK_MAP[lastToken]) {
    return {
      isDevelopable: false,
      ineligibleReason: INELIGIBLE_JIMOK_MAP[lastToken],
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
