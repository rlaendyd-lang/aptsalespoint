// 허가된 사용자만 서비스에 접근할 수 있도록 사용키(영구 / 7일 이용권) 검증 및 서명 토큰을 관리하는 모듈입니다.
// Edge Runtime(middleware.ts)과 Node.js Runtime(API Route) 모두에서 동작하도록 Web Crypto API를 사용합니다.

export const AUTH_COOKIE_NAME = '__apts_auth';
export const AUTH_COOKIE_TTL_SEC = 10 * 365 * 24 * 60 * 60; // 영구 이용키: 10년 (사실상 영구 유지)
export const WEEKLY_COOKIE_TTL_SEC = 7 * 24 * 60 * 60; // 일주일 이용키: 7일 (168시간)

export type AccessKeyType = 'permanent' | 'weekly';

// 기본 발급 영구 사용키 5개 (혼동되기 쉬운 O/0, I/1 제외, 5자리 영문 대문자+숫자 조합)
const DEFAULT_PERMANENT_KEYS = [
  'K7M3P',
  'A9R4X',
  'H2N8W',
  'T5V6C',
  'J3Q9Z',
] as const;

// 기본 발급 일주일(7일) 사용키 5개 (혼동되기 쉬운 O/0, I/1 제외, 5자리 영문 대문자+숫자 조합)
const DEFAULT_WEEKLY_KEYS = [
  'W7K4M',
  'D9P2X',
  'N6R8B',
  'C3T5Y',
  'F4V7H',
] as const;

/**
 * 허용된 영구 사용키 목록을 반환합니다.
 * 환경변수 ACCESS_KEYS(쉼표 구분)가 설정된 경우 해당 키 목록을 우선 사용합니다.
 */
export function getAllowedPermanentKeys(): string[] {
  const envKeys = process.env.ACCESS_KEYS;
  if (envKeys && envKeys.trim().length > 0) {
    return envKeys
      .split(',')
      .map((k) => k.trim().toUpperCase())
      .filter((k) => k.length > 0);
  }
  return [...DEFAULT_PERMANENT_KEYS];
}

/**
 * 허용된 일주일(7일) 사용키 목록을 반환합니다.
 * 환경변수 WEEKLY_ACCESS_KEYS(쉼표 구분)가 설정된 경우 해당 키 목록을 우선 사용합니다.
 */
export function getAllowedWeeklyKeys(): string[] {
  const envKeys = process.env.WEEKLY_ACCESS_KEYS;
  if (envKeys && envKeys.trim().length > 0) {
    return envKeys
      .split(',')
      .map((k) => k.trim().toUpperCase())
      .filter((k) => k.length > 0);
  }
  return [...DEFAULT_WEEKLY_KEYS];
}

/**
 * 사용자가 입력한 사용키의 유형('permanent' | 'weekly')을 판별합니다.
 * 유효하지 않으면 null을 반환합니다.
 */
export function resolveAccessKeyType(input: string): AccessKeyType | null {
  const normalized = input.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(normalized)) {
    return null;
  }
  if (getAllowedPermanentKeys().includes(normalized)) {
    return 'permanent';
  }
  if (getAllowedWeeklyKeys().includes(normalized)) {
    return 'weekly';
  }
  return null;
}

/**
 * 서명에 사용할 서버 비밀키를 반환합니다.
 */
export function getSigningSecret(): string {
  return (
    process.env.APP_SECURITY_SECRET ||
    process.env.GEMINI_API_KEY ||
    'aptsalespoint_edge_shield_fallback_2026'
  );
}

/**
 * HMAC-SHA256 서명을 생성합니다.
 */
export async function signPayload(payload: string, secret: string): Promise<string> {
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

/**
 * 사용키 인증 완료 후 발급할 서명된 토큰을 생성합니다.
 * - permanent: 만료 없는 영구 토큰('perm')
 * - weekly: 발급 시점으로부터 정확히 7일 뒤 만료되는 타임스탬프 토큰
 */
export async function createAccessAuthToken(
  accessKey: string,
  secret: string,
  keyType: AccessKeyType = 'permanent'
): Promise<string> {
  const expPart =
    keyType === 'weekly'
      ? String(Math.floor(Date.now() / 1000) + WEEKLY_COOKIE_TTL_SEC)
      : 'perm';
  const nonce = crypto.randomUUID().slice(0, 8);
  const keyHint = accessKey.trim().toUpperCase().slice(0, 2);
  const payload = `auth.${expPart}.${nonce}.${keyHint}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

/**
 * 쿠키에 저장된 사용키 인증 토큰이 유효하고 만료되지 않았는지 검증합니다.
 */
export async function verifyAccessAuthToken(
  token: string | undefined,
  secret: string
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 5) return false;
  const [prefix, expStr, nonce, keyHint, sig] = parts;
  if (prefix !== 'auth') return false;

  if (expStr !== 'perm') {
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
  }

  const expectedSig = await signPayload(`${prefix}.${expStr}.${nonce}.${keyHint}`, secret);
  return sig === expectedSig;
}
