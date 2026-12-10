// 허가된 사용자만 서비스에 접근할 수 있도록 사용키 검증 및 서명 토큰을 관리하는 모듈입니다.
// Edge Runtime(middleware.ts)과 Node.js Runtime(API Route) 모두에서 동작하도록 Web Crypto API를 사용합니다.

export const AUTH_COOKIE_NAME = '__apts_auth';
export const AUTH_COOKIE_TTL_SEC = 30 * 24 * 60 * 60; // 30일 유지 (카카오톡 인앱 브라우저 및 모바일 재방문 편의)

// 기본 발급 사용키 5개 (혼동되기 쉬운 O/0, I/1 제외, 5자리 영문 대문자+숫자 조합)
const DEFAULT_ACCESS_KEYS = [
  'K7M3P',
  'A9R4X',
  'H2N8W',
  'T5V6C',
  'J3Q9Z',
] as const;

/**
 * 허용된 사용키 목록을 반환합니다.
 * 환경변수 ACCESS_KEYS(쉼표 구분)가 설정된 경우 해당 키 목록을 우선 사용합니다.
 */
export function getAllowedAccessKeys(): string[] {
  const envKeys = process.env.ACCESS_KEYS;
  if (envKeys && envKeys.trim().length > 0) {
    return envKeys
      .split(',')
      .map((k) => k.trim().toUpperCase())
      .filter((k) => k.length > 0);
  }
  return [...DEFAULT_ACCESS_KEYS];
}

/**
 * 사용자가 입력한 사용키가 유효한지 검사합니다. (대소문자·앞뒤 공백 무시)
 */
export function isValidAccessKey(input: string): boolean {
  const normalized = input.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(normalized)) {
    return false;
  }
  const allowed = getAllowedAccessKeys();
  return allowed.includes(normalized);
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
 */
export async function createAccessAuthToken(
  accessKey: string,
  secret: string
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + AUTH_COOKIE_TTL_SEC;
  const nonce = crypto.randomUUID().slice(0, 8);
  const keyHint = accessKey.trim().toUpperCase().slice(0, 2);
  const payload = `auth.${exp}.${nonce}.${keyHint}`;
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

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expectedSig = await signPayload(`${prefix}.${expStr}.${nonce}.${keyHint}`, secret);
  return sig === expectedSig;
}
