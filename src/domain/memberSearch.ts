import type { UserProfile } from '@/domain/types';

const MAX_RESULTS = 8;

function memberHaystack(u: UserProfile): string {
  return [
    u.displayName,
    u.preferredName,
    u.firstName,
    u.lastName,
    u.email,
    u.contactEmail,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** Members whose name or email contains every word typed (case-insensitive). */
export function searchMembers(
  users: UserProfile[],
  query: string,
  excludeUids: ReadonlySet<string> = new Set(),
): UserProfile[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return users
    .filter((u) => !excludeUids.has(u.uid))
    .filter((u) => {
      const hay = memberHaystack(u);
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) =>
      (a.displayName ?? a.email ?? '').localeCompare(
        b.displayName ?? b.email ?? '',
      ),
    )
    .slice(0, MAX_RESULTS);
}

/** Profile with `teamId` added to teamIds and the Team Admin role turned on. */
export function withTeamAdminClub(user: UserProfile, teamId: string): UserProfile {
  return {
    ...user,
    roles: user.roles.includes('teamAdmin')
      ? user.roles
      : [...user.roles, 'teamAdmin'],
    teamIds: user.teamIds.includes(teamId)
      ? user.teamIds
      : [...user.teamIds, teamId],
  };
}

/**
 * Profile with `teamId` removed. Drops the Team Admin role when no clubs
 * are left (Team Admin requires at least one club).
 */
export function withoutTeamAdminClub(
  user: UserProfile,
  teamId: string,
): UserProfile {
  const teamIds = user.teamIds.filter((id) => id !== teamId);
  return {
    ...user,
    teamIds,
    roles:
      teamIds.length === 0
        ? user.roles.filter((r) => r !== 'teamAdmin')
        : user.roles,
  };
}
