import { describe, expect, it } from 'vitest';
import {
  searchMembers,
  withTeamAdminClub,
  withoutTeamAdminClub,
} from '@/domain/memberSearch';
import type { UserProfile } from '@/domain/types';

function user(uid: string, displayName: string, email: string, extra: Partial<UserProfile> = {}): UserProfile {
  return {
    uid,
    displayName,
    firstName: displayName.split(' ')[0],
    lastName: displayName.split(' ')[1] ?? '',
    email,
    roles: ['official'],
    teamIds: [],
    ...extra,
  } as UserProfile;
}

const users = [
  user('a', 'Jane Smith', 'jane@example.com'),
  user('b', 'John Doe', 'jd@example.com', { contactEmail: 'coach@nola.example' }),
  user('c', 'Ann Lee', 'ann@example.com'),
];

describe('searchMembers', () => {
  it('returns nothing for a blank query', () => {
    expect(searchMembers(users, ' ')).toEqual([]);
  });

  it('matches name or email, case-insensitive', () => {
    expect(searchMembers(users, 'SMITH').map((u) => u.uid)).toEqual(['a']);
    expect(searchMembers(users, 'nola').map((u) => u.uid)).toEqual(['b']);
  });

  it('requires every word to match', () => {
    expect(searchMembers(users, 'j doe').map((u) => u.uid)).toEqual(['b']);
  });

  it('leaves out excluded members', () => {
    expect(searchMembers(users, 'example', new Set(['a'])).map((u) => u.uid)).toEqual(['c', 'b']);
  });
});

describe('team admin club helpers', () => {
  it('adds the club and the Team Admin role once', () => {
    const next = withTeamAdminClub(user('a', 'Jane Smith', 'j@x'), 't1');
    expect(next.roles).toEqual(['official', 'teamAdmin']);
    expect(next.teamIds).toEqual(['t1']);
    const again = withTeamAdminClub(next, 't1');
    expect(again.roles).toEqual(['official', 'teamAdmin']);
    expect(again.teamIds).toEqual(['t1']);
  });

  it('removes the club and drops Team Admin when no clubs are left', () => {
    const two = user('a', 'Jane Smith', 'j@x', { roles: ['teamAdmin'], teamIds: ['t1', 't2'] });
    const one = withoutTeamAdminClub(two, 't1');
    expect(one.teamIds).toEqual(['t2']);
    expect(one.roles).toEqual(['teamAdmin']);
    const none = withoutTeamAdminClub(one, 't2');
    expect(none.teamIds).toEqual([]);
    expect(none.roles).toEqual([]);
  });
});
