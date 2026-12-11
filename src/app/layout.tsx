import type { Metadata, Viewport } from 'next';
import BackgroundRefreshGuard from '@/components/BackgroundRefreshGuard';
import SecurityShield from '@/components/SecurityShield';
import 'leaflet/dist/leaflet.css';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#F4F6FA',
};

export const metadata: Metadata = {
  title: '랜드 인사이트 | 실전 부동산 개발·입지·사업수지 AI',
  description:
    '대한민국 전국 어디든 실시간 공공·시장·지적도 데이터를 종합해 분양성 점수와 가설계·사업수지를 도출하는 랜드 인사이트',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: '랜드 인사이트',
  },
  icons: {
    icon: '/assets/brand-logo.jpg',
    apple: '/assets/brand-logo.jpg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="bg-[#F4F6FA] text-slate-900 antialiased selection:bg-emerald-500/20">
        <BackgroundRefreshGuard />
        <SecurityShield />
        {children}
      </body>
    </html>
  );
}
