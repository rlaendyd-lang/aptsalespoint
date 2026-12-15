/**
 * 토지작업 · 공동개발 모드 전용 클라이언트 측 종단간 암호화(Web Crypto AES-GCM) 유틸리티
 * - 상세 지번, 지주 정보, 비공개 메모, 첨부 자료 내역은 브라우저 내부에서 암호화되어
 *   본인이 설정한 열람 비밀번호(또는 기기 전용 금고 키) 없이는 누구도 복호화할 수 없습니다.
 */

export interface EncryptedVaultPayload {
  /** 암호화 알고리즘 표기 */
  algorithm: 'AES-GCM-256';
  /** Base64 인코딩된 Salt */
  saltB64: string;
  /** Base64 인코딩된 IV */
  ivB64: string;
  /** Base64 인코딩된 암호문 */
  cipherB64: string;
  /** 암호화 시각 (ISO) */
  encryptedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * 민감한 부지 상세 정보(JSON)를 AES-GCM-256으로 암호화합니다.
 */
export async function encryptSensitiveDealVault(
  plainObject: unknown,
  passphrase: string
): Promise<EncryptedVaultPayload> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(plainObject));

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded as BufferSource
  );

  return {
    algorithm: 'AES-GCM-256',
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(new Uint8Array(cipherBuffer)),
    encryptedAt: new Date().toISOString(),
  };
}

/**
 * 암호화된 부지 금고를 비밀번호로 복호화합니다. 비밀번호가 틀리면 예외가 발생합니다.
 */
export async function decryptSensitiveDealVault<T = unknown>(
  vault: EncryptedVaultPayload,
  passphrase: string
): Promise<T> {
  const salt = base64ToBytes(vault.saltB64);
  const iv = base64ToBytes(vault.ivB64);
  const cipher = base64ToBytes(vault.cipherB64);
  const key = await deriveAesKey(passphrase, salt);

  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource
  );

  const decoded = new TextDecoder().decode(plainBuffer);
  return JSON.parse(decoded) as T;
}
