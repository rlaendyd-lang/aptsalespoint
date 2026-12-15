import { NextRequest, NextResponse } from 'next/server';

export const preferredRegion = 'icn1';

const ALLOWED_WMS_LAYERS = new Set([
  'lp_pa_cbnd_bubun',
  'lp_pa_cbnd_bonbun',
  'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun',
  'lt_c_uq111',
  'lt_c_ud801',
  'lt_c_um710',
  'lt_c_uo301',
  'lt_c_upisuq151',
  'lt_c_upisuq161',
]);

/**
 * 브이월드 WMS 연속지적도 / 용도지역 오버레이 서버 프록시
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const bbox = searchParams.get('bbox') || searchParams.get('BBOX') || '';
  const layers =
    searchParams.get('layers') ||
    searchParams.get('LAYERS') ||
    'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun';
  const width = searchParams.get('width') || searchParams.get('WIDTH') || '256';
  const height = searchParams.get('height') || searchParams.get('HEIGHT') || '256';
  // 브이월드 WMS는 VERSION 1.3.0 + CRS 파라미터만 허용하므로 1.3.0으로 고정
  const version = '1.3.0';
  const srs =
    searchParams.get('srs') ||
    searchParams.get('SRS') ||
    searchParams.get('crs') ||
    searchParams.get('CRS') ||
    'EPSG:3857';

  const isAllowedLayers =
    layers.trim().length > 0 &&
    layers.split(',').every((l) => ALLOWED_WMS_LAYERS.has(l.trim()));

  if (!bbox || !isAllowedLayers) {
    return new NextResponse('Invalid WMS request', { status: 400 });
  }

  const key = process.env.VWORLD_API_KEY?.trim();
  if (!key || key.includes('your_')) {
    return new NextResponse('VWorld API key not configured', { status: 503 });
  }

  const domain =
    process.env.VWORLD_DOMAIN?.trim() || 'https://aptsalespoint-fa.vercel.app';

  const params = new URLSearchParams({
    SERVICE: 'WMS',
    REQUEST: 'GetMap',
    VERSION: version,
    LAYERS: layers,
    STYLES: '',
    ...(version === '1.3.0' ? { CRS: srs } : { SRS: srs }),
    BBOX: bbox,
    WIDTH: /^\d+$/.test(width) ? width : '256',
    HEIGHT: /^\d+$/.test(height) ? height : '256',
    FORMAT: 'image/png',
    TRANSPARENT: 'TRUE',
    KEY: key,
    DOMAIN: domain,
  });

  try {
    const res = await fetch(`https://api.vworld.kr/req/wms?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return new NextResponse('WMS fetch failed', { status: res.status });
    }

    const contentType = res.headers.get('content-type') || '';
    const buf = await res.arrayBuffer();
    if (!contentType.toLowerCase().includes('image/')) {
      // 브이월드 WMS가 HTTP 200으로 XML ServiceException을 반환한 경우 이미지로 오인하지 않도록 차단
      return new NextResponse('WMS returned non-image response', { status: 502 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch {
    return new NextResponse('WMS proxy timeout', { status: 504 });
  }
}
