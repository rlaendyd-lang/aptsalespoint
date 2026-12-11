import type { Metadata, Viewport } from 'next';
import SecurityShield from '@/components/SecurityShield';
import 'leaflet/dist/leaflet.css';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0F172A',
};

export const metadata: Metadata = {
  title: '랜드 인사이트 | 실전 부동산 개발·입지·사업수지 AI',
  description:
    '대한민국 전국 어디든 실시간 공공·시장·지적도 데이터를 종합해 분양성 점수와 가설계·사업수지를 도출하는 랜드 인사이트',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '랜드 인사이트',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body className="bg-[#0F172A] text-slate-100 antialiased selection:bg-emerald-500/30">
        <SecurityShield />
        {children}
      </body>
    </html>
  );
}
