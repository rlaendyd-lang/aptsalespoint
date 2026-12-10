import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 프로덕션 소스맵(.map) 생성 완전 차단 — 원본 TS/React 코드 노출 방지
  productionBrowserSourceMaps: false,
  // Next.js 식별 헤더 제거
  poweredByHeader: false,
  // 프로덕션 환경에서 console.* 출력 제거
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // 보안 및 크롤링 차단 HTTP 헤더 설정
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
