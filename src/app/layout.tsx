import type { Metadata, Viewport } from 'next';
import SecurityShield from '@/components/SecurityShield';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0F172A',
};

export const metadata: Metadata = {
  title: 'AI 부동산 분양성·입지 스코어링',
  description:
    '대한민국 전국 어디든 실시간 공공·시장·여론 데이터를 종합해 100점 만점 분양 성공 가능성 점수와 전략을 도출하는 AI 부동산 인텔리전스 대시보드',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'AI 분양스코어',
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
