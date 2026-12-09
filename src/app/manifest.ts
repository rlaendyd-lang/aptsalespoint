import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AI 부동산 분양성·입지 스코어링',
    short_name: 'AI 분양스코어',
    description:
      '전국 실시간 공공·시장·여론 데이터 기반 AI 부동산 청약·분양성 스코어링 대시보드',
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
