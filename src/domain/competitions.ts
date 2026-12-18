import type { Match, OrgSettings, UserProfile } from '@/domain/types';
import { DEFAULT_COMPETITIONS } from '@/domain/types';
import { IS_DSRRS } from '@/config/brand';

const LONE_STAR_MEN_ALIASES = new Set([
  'lone star men',
  'lonestar men',
  'lone star men’s',
  'lonestar men’s',
  'lone star mens',
  'lonestar mens',
]);

const LONE_STAR_WOMEN_ALIASES = new Set([
  'lone star women',
  'lonestar women',
  'lone star women’s',
  'lonestar women’s',
]);

function foldedCompetition(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\u2019']/g, '')
    .replace(/\s+/g, ' ');
}

/** User-visible conference/union copy: Lonestar (one word). */
export function displayCompetitionLabel(name: string): string {
  return name.replace(/Lone\s+Star/gi, 'Lonestar');
}

export function isLoneStarMenCompetition(name: string): boolean {
  return LONE_STAR_MEN_ALIASES.has(foldedCompetition(name));
}

export function isLoneStarWomenCompetition(name: string): boolean {
  return LONE_STAR_WOMEN_ALIASES.has(foldedCompetition(name));
}

export function competitionsEqual(a: string, b: string): boolean {
  if (foldedCompetition(a) === foldedCompetition(b)) return true;
  if (isLoneStarMenCompetition(a) && isLoneStarMenCompetition(b)) return true;
  if (isLoneStarWomenCompetition(a) && isLoneStarWomenCompetition(b)) return true;
  return false;
}

/** Deduped user-facing conference names (Lone Star → Lonestar). */
export function uniqueDisplayedCompetitions(names: Iterable<string>): string[] {
  const out: string[] = [];
  for (const raw of names) {
    const label = displayCompetitionLabel(raw.trim());
    if (!label) continue;
    if (!out.some((existing) => competitionsEqual(existing, label))) {
      out.push(label);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** Competitions this user may see/manage. Empty/omit access = all org competitions. */
export function competitionsForUser(
  org: OrgSettings,
  user: UserProfile | null,
): string[] {
  const orgList =
    org.competitions?.length > 0
      ? org.competitions
      : [...DEFAULT_COMPETITIONS];
  const access = user?.competitionAccess?.filter(Boolean) ?? [];
  if (access.length === 0) return orgList;
  return orgList.filter((c) => access.some((a) => competitionsEqual(a, c)));
}

export function matchInCompetition(
  match: Pick<Match, 'competition'> | { competition?: string },
  competition: string | null,
): boolean {
  if (!competition) return true;
  return competitionsEqual(match.competition ?? '', competition);
}

export function filterMatchesByCompetition(
  matches: Match[],
  competition: string | null,
): Match[] {
  if (!competition) return matches;
  return matches.filter((m) => matchInCompetition(m, competition));
}

/** Competition for a blank one; DSRRS gets a placeholder, not Lonestar. */
export function competitionForGender(
  gender: 'men' | 'women',
): string {
  if (IS_DSRRS) {
    return gender === 'women' ? 'Women (no competition)' : 'Men (no competition)';
  }
  return gender === 'women' ? 'Lonestar Women' : 'Lonestar Men';
}

/** Locations-tab rows with Competition = VENUE are fields only — not clubs. */
export function isVenueOnlyCompetition(competition?: string): boolean {
  const c = (competition ?? '').trim().toLowerCase();
  return c === 'venue' || c === 'venues';
}

/** Picker value meaning "type a competition that isn't listed". */
export const OTHER_COMPETITION_VALUE = '__other_competition__';

/**
 * Competition choices for forms: the competitions actually used by synced
 * teams and matches (so the list follows the Sheet). Upstream's Lonestar
 * defaults are left out unless the deployment org is `lonestar`. Falls back
 * to the org list when nothing is synced yet.
 */
export function competitionOptionsFromSchedule(opts: {
  orgCompetitions?: readonly string[];
  teamCompetitions: Iterable<string | undefined>;
  matchCompetitions: Iterable<string | undefined>;
  deployOrgId: string;
}): string[] {
  const keepLonestar = opts.deployOrgId === 'lonestar';
  const usable = (c: string | undefined): c is string => {
    const name = (c ?? '').trim();
    if (!name || isVenueOnlyCompetition(name)) return false;
    if (
      !keepLonestar &&
      (isLoneStarMenCompetition(name) || isLoneStarWomenCompetition(name))
    ) {
      return false;
    }
    return true;
  };
  const fromSchedule = uniqueDisplayedCompetitions(
    [...opts.teamCompetitions, ...opts.matchCompetitions].filter(usable),
  );
  if (fromSchedule.length > 0) return fromSchedule;
  return uniqueDisplayedCompetitions((opts.orgCompetitions ?? []).filter(usable));
}

/**
 * Level + gender for a fixture request, read from the competition name
 * ("True South Womens - D2" → women, D2). Level falls back to 'Tier 1'
 * (the Sheet sync default for a blank level); gender falls back to the
 * club's gender, then men.
 */
export function levelAndGenderFromCompetition(
  competition: string,
  clubGender?: 'men' | 'women',
): { level: string; gender: 'men' | 'women' } {
  const name = competition.trim();
  const div = /\bD(\d+)\b/i.exec(name);
  const level = div ? `D${div[1]}` : 'Tier 1';
  const gender: 'men' | 'women' = /\bwom[ae]n'?s?\b|\bwomens\b|\bgirls?\b/i.test(name)
    ? 'women'
    : /\bmen'?s?\b|\bmens\b|\bboys?\b/i.test(name)
      ? 'men'
      : clubGender ?? 'men';
  return { level, gender };
}
