import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = '__apts_sec';
const SESSION_TTL_SEC = 24 * 60 * 60; // 24시간

// IP 기반 간이 Rate Limiter (1분당 최대 80회)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function getSigningSecret(): string {
  return (
    process.env.APP_SECURITY_SECRET ||
    process.env.GEMINI_API_KEY ||
    'aptsalespoint_edge_shield_fallback_2026'
  );
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const bytes = new Uint8Array(sigBuf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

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

    // Rate Limiting
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json(
        { error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 429 }
      );
    }

    // 서명된 HttpOnly 세션 쿠키 검증 (페이지를 거치지 않은 직접 API 호출 차단)
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const isValid = await verifySessionToken(token, secret);
    if (!isValid) {
      return NextResponse.json(
        { error: '보안 세션이 만료되었거나 유효하지 않은 접근입니다. 페이지를 새로고침해 주세요.' },
        { status: 403 }
      );
    }

    return NextResponse.next();
  }

  // 3. 일반 페이지 접속 시 서명된 HttpOnly 보안 세션 쿠키 발급
  const response = NextResponse.next();
  const existingToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidCookie = await verifySessionToken(existingToken, secret);

  if (!hasValidCookie) {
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
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)'],
};
