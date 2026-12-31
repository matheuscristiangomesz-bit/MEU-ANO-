// WebAuthn (Passkey / Biometria do dispositivo) helper.
// Uses the browser's genuine platform authenticator (Face ID, Touch ID, digital Android, Windows Hello)
// as an optional quick-unlock convenience on this device after the first login.

export interface PasskeyRecord {
  credentialIdB64: string;
  label: string;
  createdAt: string;
}

function storageKey(uid: string): string {
  return `meu_ano_passkey_v1_${uid}`;
}

function bytesToB64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlToBytes(b64Url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64Url.length % 4)) % 4);
  const b64 = (b64Url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function isPlatformBiometryAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getPasskeyRecord(uid: string): PasskeyRecord | null {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PasskeyRecord>;
    if (typeof parsed.credentialIdB64 === 'string' && parsed.credentialIdB64.length > 0) {
      return {
        credentialIdB64: parsed.credentialIdB64,
        label: typeof parsed.label === 'string' ? parsed.label : 'Biometria deste dispositivo',
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function removePasskeyRecord(uid: string): void {
  try {
    localStorage.removeItem(storageKey(uid));
  } catch {
    // ignore storage errors
  }
}

export async function enrollDevicePasskey(
  uid: string,
  userEmail: string,
  displayName: string
): Promise<PasskeyRecord> {
  if (!window.PublicKeyCredential || !navigator.credentials?.create) {
    throw new Error('Este navegador ou dispositivo não oferece suporte a biometria (WebAuthn).');
  }

  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(uid.slice(0, 64));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'MEU ANO',
        id: window.location.hostname,
      },
      user: {
        id: userIdBytes,
        name: userEmail,
        displayName: displayName || userEmail,
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Cadastro biométrico cancelado.');
  }

  const record: PasskeyRecord = {
    credentialIdB64: bytesToB64Url(new Uint8Array(credential.rawId)),
    label: 'Digital / reconhecimento facial deste aparelho',
    createdAt: new Date().toISOString(),
  };

  localStorage.setItem(storageKey(uid), JSON.stringify(record));
  return record;
}

export async function verifyDevicePasskey(uid: string): Promise<boolean> {
  const record = getPasskeyRecord(uid);
  if (!record || !navigator.credentials?.get) return false;

  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: b64UrlToBytes(record.credentialIdB64),
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
    },
  });

  return Boolean(assertion);
}
