/**
 * API 응답/요청 페이로드 동적 솔트 스트림 암호화 유틸리티
 * 브라우저 네트워크 탭(F12)에서 내부 JSON 구조 및 점수 산출 데이터가 평문으로 노출되는 것을 방지합니다.
 */

const CIPHER_SEED = 'AptsP0int#Sec2026!K9xL';

function deriveStreamByte(seedBytes: Uint8Array, saltBytes: Uint8Array, index: number): number {
  const s = seedBytes[index % seedBytes.length];
  const k = saltBytes[index % saltBytes.length];
  return (s ^ k ^ ((index * 31 + 17) & 0xff)) & 0xff;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * 임의의 객체를 동적 솔트 기반 암호화 문자열({ _enc: string })로 변환
 */
export function encryptPayload(data: unknown): { _enc: string } {
  const json = JSON.stringify(data);
  const encoder = new TextEncoder();
  const plainBytes = encoder.encode(json);
  const seedBytes = encoder.encode(CIPHER_SEED);

  const salt = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(salt);
  } else {
    for (let i = 0; i < 8; i++) {
      salt[i] = Math.floor(Math.random() * 256);
    }
  }

  const out = new Uint8Array(8 + plainBytes.length);
  out.set(salt, 0);
  for (let i = 0; i < plainBytes.length; i++) {
    out[8 + i] = plainBytes[i] ^ deriveStreamByte(seedBytes, salt, i);
  }

  return { _enc: bytesToBase64(out) };
}

/**
 * 암호화된 응답({ _enc: string })을 원본 객체로 복호화 (평문 JSON 호환)
 */
export function decryptPayload<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === 'object' &&
    '_enc' in payload &&
    typeof (payload as { _enc?: unknown })._enc === 'string'
  ) {
    const raw = base64ToBytes((payload as { _enc: string })._enc);
    if (raw.length < 8) {
      throw new Error('유효하지 않은 암호화 응답입니다.');
    }
    const salt = raw.slice(0, 8);
    const cipherBytes = raw.slice(8);
    const seedBytes = new TextEncoder().encode(CIPHER_SEED);
    const plainBytes = new Uint8Array(cipherBytes.length);
    for (let i = 0; i < cipherBytes.length; i++) {
      plainBytes[i] = cipherBytes[i] ^ deriveStreamByte(seedBytes, salt, i);
    }
    const jsonStr = new TextDecoder().decode(plainBytes);
    return JSON.parse(jsonStr) as T;
  }
  return payload as T;
}

/**
 * fetch 응답(Response)을 자동으로 복호화해 JSON 객체로 반환
 */
export async function parseEncryptedResponse<T>(res: Response): Promise<T> {
  const raw = (await res.json()) as unknown;
  return decryptPayload<T>(raw);
}
