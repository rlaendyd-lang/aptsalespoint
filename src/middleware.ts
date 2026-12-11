import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  getSigningSecret,
  signPayload,
  verifyAccessAuthToken,
} from '@/lib/accessAuth';

const SESSION_COOKIE_NAME = '__apts_sec';
const SESSION_TTL_SEC = 24 * 60 * 60; // 24시간

// IP 기반 간이 Rate Limiter (1분당 최대 80회)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

async function createSessionToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const nonce = crypto.randomUUID().slice(0, 8);
  const payload = `${exp}.${nonce}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string | undefined, secret: string): Promise<boolean> {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expectedSig = await signPayload(`${expStr}.${nonce}`, secret);
  return sig === expectedSig;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 80) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. 소스맵(.map) 파일 직접 접근 전면 차단
  if (pathname.endsWith('.map')) {
    return new NextResponse('Not Found', { status: 404 });
  }

  const secret = getSigningSecret();

  // 2. API 엔드포인트 보호 (외부 직접 스크래핑·curl 호출 차단)
  if (pathname.startsWith('/api/')) {
    // Vercel Cron 자동 수집 엔드포인트는 Cron 시크릿/헤더 허용
    if (pathname.startsWith('/api/cron/')) {
      const authHeader = request.headers.get('authorization');
      const isVercelCron = request.headers.get('x-vercel-cron') === '1';
      const cronSecret = process.env.CRON_SECRET;
      if (isVercelCron || (cronSecret && authHeader === `Bearer ${cronSecret}`)) {
        return NextResponse.next();
      }
    }

    // Sec-Fetch-Site 교차 출처 차단
    const fetchSite = request.headers.get('sec-fetch-site');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      return NextResponse.json(
        { error: '허용되지 않은 외부 접근입니다.' },
        { status: 403 }
      );
    }

    // Rate Limiting (지도 타일·WMS 오버레이는 한 번에 수십 장을 호출하므로 제한 제외)
    const isMapTileProxy =
      pathname.startsWith('/api/vworld-tile') || pathname.startsWith('/api/vworld-wms');
    if (!isMapTileProxy) {
      const clientIp =
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
      if (!checkRateLimit(clientIp)) {
        return NextResponse.json(
          { error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
          { status: 429 }
        );
      }
    }

    // 서명된 HttpOnly 세션 쿠키 검증 (페이지를 거치지 않은 직접 API 호출 차단)
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const isValidSession = await verifySessionToken(token, secret);
    if (!isValidSession) {
      return NextResponse.json(
        { error: '보안 세션이 만료되었거나 유효하지 않은 접근입니다. 페이지를 새로고침해 주세요.' },
        { status: 403 }
      );
    }

    // 사용키 인증 엔드포인트(/api/auth/verify-key)를 제외한 모든 API는 사용키 인증 쿠키 필수
    if (!pathname.startsWith('/api/auth/')) {
      const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
      const isValidAuth = await verifyAccessAuthToken(authToken, secret);
      if (!isValidAuth) {
        return NextResponse.json(
          { error: '사용키 인증이 필요합니다. 사용키를 입력한 뒤 이용해 주세요.' },
          { status: 401 }
        );
      }
    }

    return NextResponse.next();
  }

  // 3. 일반 페이지 접속 시 사용키 인증 여부 확인 및 세션 쿠키 발급
  const existingSession = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidSession = await verifySessionToken(existingSession, secret);

  const existingAuth = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const hasValidAuth = await verifyAccessAuthToken(existingAuth, secret);

  let response: NextResponse;

  if (!hasValidAuth && pathname !== '/access') {
    // 사용키 미인증 상태에서는 메인 화면 대신 사용키 입력 화면(/access)으로 이동
    response = NextResponse.redirect(new URL('/access', request.url));
  } else if (hasValidAuth && pathname === '/access') {
    // 이미 사용키 인증이 완료된 사용자는 바로 메인 화면으로 이동
    response = NextResponse.redirect(new URL('/', request.url));
  } else {
    response = NextResponse.next();
  }

  if (!hasValidSession) {
    const newToken = await createSessionToken(secret);
    response.cookies.set(SESSION_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_SEC,
    });
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|robots.txt|guide/|assets/|promo/).*)',
  ],
};
