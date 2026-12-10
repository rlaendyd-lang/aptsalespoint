import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '랜드 인사이트',
    short_name: '랜드 인사이트',
    description:
      '전국 실시간 공공·시장·지적도 데이터 기반 부동산 개발·분양성 스코어링 플랫폼',
    start_url: '/',
    display: 'standalone',
    background_color: '#0F172A',
    theme_color: '#0F172A',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
