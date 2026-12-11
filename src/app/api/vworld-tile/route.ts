import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_LAYERS: Record<string, { ext: 'png' | 'jpeg'; contentType: string }> = {
  Base: { ext: 'png', contentType: 'image/png' },
  Satellite: { ext: 'jpeg', contentType: 'image/jpeg' },
  Hybrid: { ext: 'png', contentType: 'image/png' },
};

/**
 * 브이월드 WMTS 지도 타일(일반지도 · 위성영상 · 하이브리드 라벨) 서버 프록시
 * - VWORLD_API_KEY를 클라이언트에 노출하지 않고 안전하게 지도 타일을 제공합니다.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const layer = searchParams.get('layer') || 'Satellite';
  const z = searchParams.get('z') || '';
  const y = searchParams.get('y') || '';
  const x = searchParams.get('x') || '';

  const layerCfg = ALLOWED_LAYERS[layer];
  if (!layerCfg || !/^\d+$/.test(z) || !/^\d+$/.test(y) || !/^\d+$/.test(x)) {
    return new NextResponse('Invalid tile request', { status: 400 });
  }

  const key = process.env.VWORLD_API_KEY?.trim();
  if (!key || key.includes('your_')) {
    return new NextResponse('VWorld API key not configured', { status: 503 });
  }

  const targetUrl = `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(
    key
  )}/${layer}/${z}/${y}/${x}.${layerCfg.ext}`;

  try {
    const res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return new NextResponse('Tile fetch failed', { status: res.status });
    }

    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': layerCfg.contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  } catch {
    return new NextResponse('Tile proxy timeout', { status: 504 });
  }
}
