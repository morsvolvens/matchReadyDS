import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  OAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type AuthProvider,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '@/services/firebase';
import { APP_NAME } from '@/config/brand';

const googleProvider = new GoogleAuthProvider();
const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export function requireAuth() {
  if (!isFirebaseConfigured || !auth) {
    throw new Error(
      'Firebase Auth is not configured. Check VITE_FIREBASE_* in .env.local.',
    );
  }
  return auth;
}

function isPopupBlockedError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  // Only true blocks — do NOT treat cancelled-popup-request as blocked.
  return (
    code === 'auth/popup-blocked' ||
    (err instanceof Error &&
      /popup/i.test(err.message) &&
      /blocked/i.test(err.message))
  );
}

export function isMissingRedirectStateError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes('missing initial state');
}

const POPUP_BLOCKED_HELP = `Sign-in pop-up was blocked. Allow pop-ups for ${APP_NAME}, or open this site in Safari or Chrome (not an in-app or private browser), then try again.`;

/**
 * Popup-only sign-in. Redirect auth loses sessionStorage on many mobile and
 * privacy browsers ("missing initial state") — see Firebase redirect best practices.
 */
async function signInWithProvider(
  provider: AuthProvider,
): Promise<User | null> {
  const a = requireAuth();
  try {
    const result = await signInWithPopup(a, provider);
    return result.user;
  } catch (err) {
    if (isPopupBlockedError(err)) {
      throw new Error(POPUP_BLOCKED_HELP);
    }
    throw err;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  return signInWithProvider(googleProvider);
}

export async function signInWithApple(): Promise<User | null> {
  return signInWithProvider(appleProvider);
}

/** Complete a stale redirect sign-in if present (usually no-op with popup auth). */
export async function completeRedirectSignIn(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return null;
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err) {
    if (isMissingRedirectStateError(err)) {
      console.warn('Ignoring stale redirect sign-in state', err);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  if (!auth) return;
  await firebaseSignOut(auth);
}

// ------------------------------------------------- email + password

/**
 * Email/password accounts must verify their address before the app treats
 * them as signed in (Google accounts are verified by Google). This stops
 * someone claiming a club contact's email to be auto-approved as Team Admin.
 */
export function needsEmailVerification(user: User): boolean {
  return (
    !user.emailVerified &&
    user.providerData.length > 0 &&
    user.providerData.every((p) => p.providerId === 'password')
  );
}

function verificationSettings() {
  return typeof window !== 'undefined'
    ? { url: window.location.origin + '/' }
    : undefined;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const result = await signInWithEmailAndPassword(
    requireAuth(),
    email.trim(),
    password,
  );
  return result.user;
}

/** Create an account and send the verification email. */
export async function registerWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const result = await createUserWithEmailAndPassword(
    requireAuth(),
    email.trim(),
    password,
  );
  await sendEmailVerification(result.user, verificationSettings());
  return result.user;
}

export async function resendVerificationEmail(): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Sign in again to resend the email.');
  await sendEmailVerification(user, verificationSettings());
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(requireAuth(), email.trim(), verificationSettings());
}

const authListeners = new Set<(user: User | null) => void>();

/**
 * After the user clicks the link in the verification email: reload, refresh
 * the ID token (so Cloud Functions see email_verified) and let the app in.
 */
export async function recheckEmailVerified(): Promise<boolean> {
  const user = requireAuth().currentUser;
  if (!user) return false;
  await user.reload();
  if (!user.emailVerified) return false;
  await user.getIdToken(true);
  for (const listener of authListeners) listener(user);
  return true;
}

/** Signed in with a password but not verified yet (for the sign-in screen). */
export function pendingVerificationEmail(): string | null {
  const user = auth?.currentUser;
  return user && needsEmailVerification(user) ? (user.email ?? '') : null;
}

/**
 * Subscribe to Firebase Auth; no-op when Firebase is not configured.
 * Unverified email/password accounts are reported as signed out.
 */
export function subscribeAuth(
  onUser: (user: User | null) => void,
): () => void {
  if (!isFirebaseConfigured || !auth) {
    onUser(null);
    return () => undefined;
  }
  const emit = (user: User | null) =>
    onUser(user && needsEmailVerification(user) ? null : user);
  authListeners.add(emit);
  const unsub = onAuthStateChanged(auth, emit);
  return () => {
    authListeners.delete(emit);
    unsub();
  };
}
