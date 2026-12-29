// Client-side AES-256-GCM encryption for sensitive health vault records and file attachments.
// Keys are derived in memory via PBKDF2-SHA256 and never sent to any server or stored in localStorage.

const VERIFY_TOKEN = 'MEU_ANO_HEALTH_VAULT_V1_OK';
const PBKDF2_ITERATIONS = 250_000;

export function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generateSaltB64(): string {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return bytesToB64(salt);
}

export async function deriveVaultKey(passphrase: string, saltB64: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: b64ToBytes(saltB64),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBytes(
  key: CryptoKey,
  plainBytes: Uint8Array<ArrayBuffer>
): Promise<{ cipherB64: string; ivB64: string }> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  return {
    cipherB64: bytesToB64(new Uint8Array(cipherBuf)),
    ivB64: bytesToB64(iv),
  };
}

export async function decryptBytes(
  key: CryptoKey,
  cipherB64: string,
  ivB64: string
): Promise<Uint8Array<ArrayBuffer>> {
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(ivB64) },
    key,
    b64ToBytes(cipherB64)
  );
  return new Uint8Array(plainBuf);
}

export async function encryptJson<T>(
  key: CryptoKey,
  value: T
): Promise<{ cipherB64: string; ivB64: string }> {
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return encryptBytes(key, copy);
}

export async function decryptJson<T>(
  key: CryptoKey,
  cipherB64: string,
  ivB64: string
): Promise<T> {
  const bytes = await decryptBytes(key, cipherB64, ivB64);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

export async function createVaultVerifier(
  key: CryptoKey
): Promise<{ verifyB64: string; verifyIvB64: string }> {
  const { cipherB64, ivB64 } = await encryptJson(key, { t: VERIFY_TOKEN });
  return { verifyB64: cipherB64, verifyIvB64: ivB64 };
}

export async function checkVaultVerifier(
  key: CryptoKey,
  verifyB64: string,
  verifyIvB64: string
): Promise<boolean> {
  try {
    const res = await decryptJson<{ t?: string }>(key, verifyB64, verifyIvB64);
    return res.t === VERIFY_TOKEN;
  } catch {
    return false;
  }
}
