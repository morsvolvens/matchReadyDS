import { describe, expect, it } from 'vitest';
import type { User } from 'firebase/auth';
import { needsEmailVerification } from './auth';

const user = (emailVerified: boolean, providers: string[]) =>
  ({ emailVerified, providerData: providers.map((providerId) => ({ providerId })) }) as unknown as User;

describe('needsEmailVerification', () => {
  it('blocks unverified email/password accounts only', () => {
    expect(needsEmailVerification(user(false, ['password']))).toBe(true);
    expect(needsEmailVerification(user(true, ['password']))).toBe(false);
    expect(needsEmailVerification(user(false, ['google.com']))).toBe(false);
    expect(needsEmailVerification(user(false, ['google.com', 'password']))).toBe(false);
  });
});
