import { NextRequest, NextResponse } from 'next/server';

export const preferredRegion = 'icn1';

const ALLOWED_LAYERS: Record<string, { ext: 'png' | 'jpeg'; contentType: string }> = {
  Base: { ext: 'png', contentType: 'image/png' },
  Satellite: { ext: 'jpeg', contentType: 'image/jpeg' },
  Hybrid: { ext: 'png', contentType: 'image/png' },
};

/**
 * 브이월드 지도 타일(일반지도 · 위성영상 · 하이브리드 라벨) 서버 프록시
 * - 초고속 브이월드 타일 CDN(xdworld.vworld.kr, z/x/y)을 1차로 조회하고,
 *   실패 시 공식 WMTS(api.vworld.kr, z/y/x)로 자동 폴백합니다.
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

  const candidateUrls: string[] = [
    `https://xdworld.vworld.kr/2d/${layer}/service/${z}/${x}/${y}.${layerCfg.ext}`,
  ];
  if (key && !key.includes('your_')) {
    candidateUrls.push(
      `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(
        key
      )}/${layer}/${z}/${y}/${x}.${layerCfg.ext}`
    );
  }

  for (const targetUrl of candidateUrls) {
    try {
      const res = await fetch(targetUrl, {
        signal: AbortSignal.timeout(4000),
        next: { revalidate: 86400 },
      });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) continue;

      const buf = await res.arrayBuffer();
      return new NextResponse(buf, {
        status: 200,
        headers: {
          'Content-Type': layerCfg.contentType,
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    } catch {
      // 다음 후보 엔드포인트로 폴백
    }
  }

  return new NextResponse('Tile fetch failed', { status: 502 });
}
