import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  OAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { COLLECTION_PATHS, LIMITS, safeId, sanitizeOptStr, sanitizeStr } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.languageCode = 'pt-BR';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export const APPLE_AUTH_ENABLED = import.meta.env.VITE_APPLE_AUTH_ENABLED === 'true';

const MAGIC_EMAIL_KEY = 'meu_ano_magic_email_v1';
const MAGIC_SENT_AT_KEY = 'meu_ano_magic_sent_at_v1';
const DEVICE_ID_KEY = 'meu_ano_device_id_v1';
const KEEP_CONNECTED_KEY = 'meu_ano_keep_connected_v1';

export const MAGIC_LINK_VALID_MINUTES = 15;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function friendlyFirestoreMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Cota diária do banco de dados atingida. Ela será renovada amanhã.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return 'Sem permissão para concluir esta operação. Verifique se sua conta está autenticada.';
  }
  if (raw.includes('the client is offline') || raw.includes('unavailable')) {
    return 'Sem conexão com o banco de dados no momento. Tente novamente.';
  }
  return 'Não foi possível salvar os dados. Tente novamente.';
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function getSavedKeepConnected(): boolean {
  try {
    const raw = localStorage.getItem(KEEP_CONNECTED_KEY);
    if (raw === '0') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export async function applyAuthPersistence(keepConnected: boolean): Promise<void> {
  try {
    localStorage.setItem(KEEP_CONNECTED_KEY, keepConnected ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  await setPersistence(
    auth,
    keepConnected ? browserLocalPersistence : browserSessionPersistence
  );
}

export async function checkServerAuthGuard(
  action: 'login' | 'signup' | 'magic_link' | 'reset',
  email?: string
): Promise<{ allowed: boolean; error?: string; retryAfterSec?: number }> {
  try {
    const res = await fetch('/api/auth/guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, email }),
    });
    if (res.status === 429) {
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        retryAfterSec?: number;
      };
      return {
        allowed: false,
        error: data.error || 'Você tentou muitas vezes. Aguarde alguns minutos e tente de novo.',
        retryAfterSec: data.retryAfterSec,
      };
    }
    return { allowed: true };
  } catch {
    // If deployed without the Node server (e.g., static CDN), let Firebase Auth enforce rate limits.
    return { allowed: true };
  }
}

export async function signInWithGoogle(keepConnected = true): Promise<User> {
  await applyAuthPersistence(keepConnected);
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signInWithApple(keepConnected = true): Promise<User> {
  await applyAuthPersistence(keepConnected);
  const credential = await signInWithPopup(auth, appleProvider);
  return credential.user;
}

export async function signInWithEmail(
  email: string,
  password: string,
  keepConnected = true
): Promise<User> {
  const guard = await checkServerAuthGuard('login');
  if (!guard.allowed) {
    const err = new Error(guard.error || 'rate-limited') as Error & { code: string };
    err.code = 'auth/too-many-requests';
    throw err;
  }
  await applyAuthPersistence(keepConnected);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  keepConnected = true
): Promise<User> {
  const guard = await checkServerAuthGuard('signup');
  if (!guard.allowed) {
    const err = new Error(guard.error || 'rate-limited') as Error & { code: string };
    err.code = 'auth/too-many-requests';
    throw err;
  }
  await applyAuthPersistence(keepConnected);
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // User can resend verification from the app screen if this fails
  }
  return credential.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const guard = await checkServerAuthGuard('reset', email);
  if (!guard.allowed) {
    const err = new Error(guard.error || 'rate-limited') as Error & { code: string };
    err.code = 'auth/too-many-requests';
    throw err;
  }
  await sendPasswordResetEmail(auth, email.trim(), {
    url: `${window.location.origin}${window.location.pathname}`,
    handleCodeInApp: false,
  });
}

export async function sendMagicLinkEmail(email: string, keepConnected = true): Promise<void> {
  const guard = await checkServerAuthGuard('magic_link', email);
  if (!guard.allowed) {
    const err = new Error(guard.error || 'rate-limited') as Error & { code: string };
    err.code = 'auth/too-many-requests';
    throw err;
  }
  await applyAuthPersistence(keepConnected);
  const cleanEmail = email.trim();
  await sendSignInLinkToEmail(auth, cleanEmail, {
    url: `${window.location.origin}${window.location.pathname}`,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(MAGIC_EMAIL_KEY, cleanEmail);
    localStorage.setItem(MAGIC_SENT_AT_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export function isPendingMagicLink(): boolean {
  if (typeof window === 'undefined') return false;
  return isSignInWithEmailLink(auth, window.location.href);
}

export function getSavedMagicLinkEmail(): string {
  try {
    return localStorage.getItem(MAGIC_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export function clearMagicLinkStorage(): void {
  try {
    localStorage.removeItem(MAGIC_EMAIL_KEY);
    localStorage.removeItem(MAGIC_SENT_AT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isMagicLinkLocallyExpired(): boolean {
  try {
    const raw = localStorage.getItem(MAGIC_SENT_AT_KEY);
    if (!raw) return false;
    const sentAt = Number(raw);
    if (!Number.isFinite(sentAt) || sentAt <= 0) return false;
    return Date.now() - sentAt > MAGIC_LINK_VALID_MINUTES * 60 * 1000;
  } catch {
    return false;
  }
}

export async function completeMagicLinkSignIn(email: string): Promise<User> {
  if (isMagicLinkLocallyExpired()) {
    clearMagicLinkStorage();
    const err = new Error('expired-link') as Error & { code: string };
    err.code = 'auth/expired-action-code';
    throw err;
  }
  const cleanEmail = email.trim();
  const credential = await signInWithEmailLink(auth, cleanEmail, window.location.href);
  clearMagicLinkStorage();
  // Strip auth query params cleanly without reloading the app
  try {
    window.history.replaceState({}, document.title, window.location.pathname);
  } catch {
    // ignore
  }
  return credential.user;
}

export async function updateUserDisplayName(user: User, displayName: string): Promise<void> {
  const clean = sanitizeStr(displayName, LIMITS.displayNameMax);
  if (!clean) return;
  await updateProfile(user, { displayName: clean });
  if (user.emailVerified) {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { displayName: clean, updatedAt: serverTimestamp() });
    }
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

// Device session tracking (NO passwords, NO IPs, NO tokens stored in Firestore)
export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const next = `dev_${crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
    localStorage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    return safeId();
  }
}

export function detectDeviceInfo(): {
  deviceName: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  browser: string;
  os: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let os = 'Sistema';
  if (/iPhone/i.test(ua)) os = 'iPhone (iOS)';
  else if (/iPad/i.test(ua)) os = 'iPad (iPadOS)';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let deviceType: 'desktop' | 'mobile' | 'tablet' = 'desktop';
  if (/iPad|Tablet/i.test(ua)) deviceType = 'tablet';
  else if (/Mobi|iPhone|Android/i.test(ua)) deviceType = 'mobile';

  const deviceName = sanitizeStr(`${browser} em ${os}`, 120);
  return { deviceName, deviceType, browser: sanitizeStr(browser, 60), os: sanitizeStr(os, 60) };
}

export async function registerCurrentDeviceSession(user: User): Promise<string> {
  const deviceId = getOrCreateDeviceId();
  if (!user.emailVerified) return deviceId;
  const info = detectDeviceInfo();
  const ref = doc(db, 'users', user.uid, 'sessoes_dispositivos', deviceId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      ownerId: user.uid,
      deviceName: info.deviceName,
      deviceType: info.deviceType,
      browser: info.browser,
      os: info.os,
      revoked: false,
      lastActiveAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      deviceName: info.deviceName,
      browser: info.browser,
      os: info.os,
      revoked: false,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  return deviceId;
}

export async function revokeDeviceSession(uid: string, deviceId: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'sessoes_dispositivos', deviceId);
  await updateDoc(ref, { revoked: true, updatedAt: serverTimestamp() });
}

export async function revokeAllSessionsEverywhere(user: User): Promise<{ revokedTokens: boolean }> {
  // 1. Mark all registered device docs as revoked (instant real-time sign-out on other clients)
  const snap = await getDocs(collection(db, 'users', user.uid, 'sessoes_dispositivos'));
  if (!snap.empty) {
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(d.ref, { revoked: true, updatedAt: serverTimestamp() });
    });
    await batch.commit();
  }

  // 2. Ask server to revoke Firebase refresh tokens if Admin IAM allows it
  let revokedTokens = false;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/sessions/revoke-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.ok) {
      const json = (await res.json()) as { revokedTokens?: boolean };
      revokedTokens = Boolean(json.revokedTokens);
    }
  } catch {
    // Graceful fallback: Firestore revocation already ran
  }

  await signOut(auth);
  return { revokedTokens };
}

// Deletes all Firestore documents belonging to the user and then deletes the Auth account.
export async function deleteAllUserDataAndAccount(user: User): Promise<void> {
  // Check recent authentication before wiping Firestore so we never delete data
  // if Firebase Auth later rejects deleteUser with auth/requires-recent-login.
  const lastSignInMs = user.metadata.lastSignInTime
    ? new Date(user.metadata.lastSignInTime).getTime()
    : 0;
  if (!lastSignInMs || Date.now() - lastSignInMs > 5 * 60 * 1000) {
    const err = new Error('requires-recent-login') as Error & { code: string };
    err.code = 'auth/requires-recent-login';
    throw err;
  }

  const uid = user.uid;
  const collectionsToWipe = [
    ...Object.values(COLLECTION_PATHS),
    'exames_arquivos',
    'midia_capas',
    'preferencias',
    'saude_config',
    'sessoes_dispositivos',
  ];

  for (const colName of collectionsToWipe) {
    const snap = await getDocs(collection(db, 'users', uid, colName));
    if (snap.empty) continue;
    // Batch deletes in chunks of 400
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'users', uid)).catch(() => undefined);
  await deleteUser(user);
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeStr(
    user.displayName || user.email.split('@')[0] || 'Usuário',
    LIMITS.displayNameMax
  );
  const email = sanitizeStr(user.email, LIMITS.emailMax);
  const photoURL = sanitizeOptStr(user.photoURL, LIMITS.photoURLMax);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        (existing.photoURL ?? null) !== photoURL
      ) {
        await updateDoc(ref, {
          displayName,
          email,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
