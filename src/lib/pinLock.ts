// Optional local app PIN lock (PBKDF2-SHA256 hashed; NEVER stores plaintext PIN)
export interface PinLockConfig {
  saltB64: string;
  hashB64: string;
  timeoutMinutes: number; // 0 = only on app open, otherwise idle minutes
  pinLength: number;
}

const ITERATIONS = 250_000;

function pinStorageKey(uid: string): string {
  return `meu_ano_pin_lock_v1_${uid}`;
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function derivePinHash(pin: string, saltB64: string): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: b64ToBytes(saltB64),
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}

export function getPinLockConfig(uid: string): PinLockConfig | null {
  try {
    const raw = localStorage.getItem(pinStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinLockConfig>;
    if (
      typeof parsed.saltB64 === 'string' &&
      typeof parsed.hashB64 === 'string' &&
      typeof parsed.timeoutMinutes === 'number' &&
      typeof parsed.pinLength === 'number'
    ) {
      return {
        saltB64: parsed.saltB64,
        hashB64: parsed.hashB64,
        timeoutMinutes: parsed.timeoutMinutes,
        pinLength: parsed.pinLength,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function savePinLockConfig(
  uid: string,
  pin: string,
  timeoutMinutes: number
): Promise<PinLockConfig> {
  const clean = pin.replace(/\D/g, '');
  if (clean.length < 4 || clean.length > 6) {
    throw new Error('O PIN deve ter entre 4 e 6 dígitos numéricos.');
  }
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = bytesToB64(saltBytes);
  const hashB64 = await derivePinHash(clean, saltB64);
  const cfg: PinLockConfig = {
    saltB64,
    hashB64,
    timeoutMinutes: Math.max(0, Math.min(60, Math.round(timeoutMinutes))),
    pinLength: clean.length,
  };
  localStorage.setItem(pinStorageKey(uid), JSON.stringify(cfg));
  return cfg;
}

export function updatePinLockTimeout(uid: string, timeoutMinutes: number): PinLockConfig | null {
  const current = getPinLockConfig(uid);
  if (!current) return null;
  const next: PinLockConfig = {
    ...current,
    timeoutMinutes: Math.max(0, Math.min(60, Math.round(timeoutMinutes))),
  };
  localStorage.setItem(pinStorageKey(uid), JSON.stringify(next));
  return next;
}

export function removePinLockConfig(uid: string): void {
  try {
    localStorage.removeItem(pinStorageKey(uid));
  } catch {
    // ignore storage errors
  }
}

export async function verifyPinLock(uid: string, pin: string): Promise<boolean> {
  const cfg = getPinLockConfig(uid);
  if (!cfg) return true;
  const clean = pin.replace(/\D/g, '');
  if (!clean) return false;
  const candidate = await derivePinHash(clean, cfg.saltB64);
  // Constant-time string comparison
  if (candidate.length !== cfg.hashB64.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ cfg.hashB64.charCodeAt(i);
  }
  return diff === 0;
}
