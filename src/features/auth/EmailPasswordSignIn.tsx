import { useState, type FormEvent } from 'react';
import { Button, TextInput } from '@patternfly/react-core';
import {
  pendingVerificationEmail,
  recheckEmailVerified,
  registerWithEmailPassword,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmailPassword,
  signOutFirebase,
  needsEmailVerification,
} from '@/services/auth';
import { isFirebaseConfigured } from '@/services/firebase';

type Mode = 'closed' | 'signin' | 'register' | 'reset' | 'verify';

const MIN_PASSWORD = 8;

function codeOf(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return err instanceof Error ? err.message : '';
}

function emailAuthError(err: unknown): string {
  const code = codeOf(err);
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Email or password is incorrect. If you usually use Google, tap Continue with Google instead.';
  }
  if (code.includes('email-already-in-use')) {
    return 'That email already has an account. Sign in instead, use Continue with Google, or reset your password.';
  }
  if (code.includes('weak-password')) return `Use a password of at least ${MIN_PASSWORD} characters.`;
  if (code.includes('invalid-email')) return 'Enter a valid email address.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a few minutes and try again.';
  if (code.includes('operation-not-allowed')) {
    return 'Email sign-in is not enabled yet. In Firebase Console → Authentication → Sign-in method, enable Email/Password.';
  }
  if (code.includes('network-request-failed')) return 'No connection. Check your internet and try again.';
  return err instanceof Error ? err.message : 'Something went wrong. Try again.';
}

/**
 * Email + password sign-in for people without a Google account: sign in,
 * create an account (verified by email link) and reset a forgotten password.
 */
export function EmailPasswordSignIn({ disabled }: { disabled?: boolean }) {
  const [mode, setMode] = useState<Mode>(() =>
    isFirebaseConfigured && pendingVerificationEmail() != null ? 'verify' : 'closed',
  );
  const [email, setEmail] = useState(() => pendingVerificationEmail() ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setNote(null);
    setPassword('');
    setConfirm('');
  };

  const run = async (fn: () => Promise<void>) => {
    if (!isFirebaseConfigured) {
      setError('Firebase is not configured.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await fn();
    } catch (err) {
      setError(emailAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signin') {
      void run(async () => {
        const user = await signInWithEmailPassword(email, password);
        if (needsEmailVerification(user)) {
          go('verify');
          setNote('Verify your email first. Check your inbox for the link, or resend it below.');
        }
      });
    } else if (mode === 'register') {
      if (password.length < MIN_PASSWORD) {
        setError(`Use a password of at least ${MIN_PASSWORD} characters.`);
        return;
      }
      if (password !== confirm) {
        setError('Passwords do not match.');
        return;
      }
      void run(async () => {
        await registerWithEmailPassword(email, password);
        go('verify');
        setNote(`We sent a link to ${email.trim()}. Open it, then come back and tap “I’ve verified”.`);
      });
    } else if (mode === 'reset') {
      void run(async () => {
        await sendPasswordReset(email);
        setNote(`If ${email.trim()} has an account, a reset link is on its way. Check spam too.`);
      });
    }
  };

  if (mode === 'closed') {
    return (
      <Button
        variant="link"
        isBlock
        className="rs-signin__provider"
        isDisabled={disabled}
        onClick={() => go('signin')}
      >
        Use email and password instead
      </Button>
    );
  }

  if (mode === 'verify') {
    return (
      <div className="rs-stack" aria-live="polite">
        <p className="rs-signin__note" role="status">
          {note ?? `Check ${email || 'your inbox'} for a verification link, then tap “I’ve verified”.`}
        </p>
        {error && (
          <p className="rs-signin__note" role="alert">
            {error}
          </p>
        )}
        <Button
          variant="primary"
          isBlock
          isLoading={busy}
          isDisabled={busy}
          onClick={() =>
            void run(async () => {
              const ok = await recheckEmailVerified();
              if (!ok) setError('Not verified yet. Open the link in the email, then try again.');
            })
          }
        >
          I’ve verified
        </Button>
        <Button
          variant="link"
          isBlock
          isDisabled={busy}
          onClick={() =>
            void run(async () => {
              await resendVerificationEmail();
              setNote('Sent again. Check your inbox and spam folder.');
            })
          }
        >
          Resend the email
        </Button>
        <Button
          variant="link"
          isBlock
          isDisabled={busy}
          onClick={() => {
            void signOutFirebase();
            go('signin');
          }}
        >
          Use a different account
        </Button>
      </div>
    );
  }

  const title =
    mode === 'signin' ? 'Sign in with email' : mode === 'register' ? 'Create an account' : 'Reset your password';

  return (
    <form className="rs-stack" onSubmit={onSubmit} aria-label={title} noValidate>
      <p className="rs-signin__note">
        <strong>{title}</strong>
      </p>
      <TextInput
        id="signin-email"
        type="email"
        value={email}
        onChange={(_, v) => setEmail(v)}
        autoComplete="email"
        aria-label="Email"
        placeholder="Email"
        isRequired
      />
      {mode !== 'reset' && (
        <TextInput
          id="signin-password"
          type="password"
          value={password}
          onChange={(_, v) => setPassword(v)}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          aria-label="Password"
          placeholder={mode === 'register' ? `Password (at least ${MIN_PASSWORD} characters)` : 'Password'}
          isRequired
        />
      )}
      {mode === 'register' && (
        <TextInput
          id="signin-password-confirm"
          type="password"
          value={confirm}
          onChange={(_, v) => setConfirm(v)}
          autoComplete="new-password"
          aria-label="Confirm password"
          placeholder="Confirm password"
          isRequired
        />
      )}
      {error && (
        <p className="rs-signin__note" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className="rs-signin__note" role="status">
          {note}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        isBlock
        isLoading={busy}
        isDisabled={busy || disabled || !email.trim() || (mode !== 'reset' && !password)}
      >
        {mode === 'signin' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset link'}
      </Button>
      <div className="rs-actions rs-actions--inline">
        {mode !== 'signin' && (
          <Button variant="link" isInline onClick={() => go('signin')}>
            I have an account
          </Button>
        )}
        {mode !== 'register' && (
          <Button variant="link" isInline onClick={() => go('register')}>
            Create an account
          </Button>
        )}
        {mode !== 'reset' && (
          <Button variant="link" isInline onClick={() => go('reset')}>
            Forgot password?
          </Button>
        )}
      </div>
    </form>
  );
}
