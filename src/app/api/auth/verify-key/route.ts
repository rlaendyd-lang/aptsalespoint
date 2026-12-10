import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  AUTH_COOKIE_TTL_SEC,
  WEEKLY_COOKIE_TTL_SEC,
  createAccessAuthToken,
  getSigningSecret,
  resolveAccessKeyType,
} from '@/lib/accessAuth';

// 무작위 대입(브루트포스) 방지를 위한 IP별 실패 횟수 기록 (1분당 최대 10회)
const attemptMap = new Map<string, { count: number; resetAt: number }>();

function checkAuthAttemptLimit(ip: string): boolean {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now > entry.resetAt) {
    attemptMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 10) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

    if (!checkAuthAttemptLimit(clientIp)) {
      return NextResponse.json(
        { ok: false, error: '입력 시도가 너무 많습니다. 1분 후 다시 시도해 주세요.' },
        { status: 429 }
      );
    }

    const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
    const rawKey = typeof body?.key === 'string' ? body.key : '';

    if (!rawKey.trim()) {
      return NextResponse.json(
        { ok: false, error: '사용키 5자리를 입력해 주세요.' },
        { status: 400 }
      );
    }

    const keyType = resolveAccessKeyType(rawKey);
    if (!keyType) {
      return NextResponse.json(
        { ok: false, error: '유효하지 않은 사용키입니다. 관리자에게 발급받은 5자리 키를 확인해 주세요.' },
        { status: 401 }
      );
    }

    const secret = getSigningSecret();
    const token = await createAccessAuthToken(rawKey, secret, keyType);
    const cookieMaxAge =
      keyType === 'weekly' ? WEEKLY_COOKIE_TTL_SEC : AUTH_COOKIE_TTL_SEC;

    const response = NextResponse.json({ ok: true, keyType });
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: cookieMaxAge,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: '인증 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
      { status: 500 }
    );
  }
}
