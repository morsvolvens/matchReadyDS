import {
  formatTeamDisplayLabel,
  matchTeamDisplayNames,
} from './matchCardFooter';
import type { Match, Team } from './types';

type TeamsById = ReadonlyMap<string, Pick<Team, 'abbreviation' | 'name'>>;

/** Home and away labels exactly as the match card shows them, e.g. "(BR) Baton Rouge". */
export function matchTeamLabels(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId' | 'homeTeamName' | 'awayTeamName'>,
  teamsById: TeamsById,
): [string, string] {
  const { home, away } = matchTeamDisplayNames(match, teamsById);
  return [formatTeamDisplayLabel(home), formatTeamDisplayLabel(away)];
}

/** Team filter: the match is shown when either side has this label. */
export function matchHasTeam(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId' | 'homeTeamName' | 'awayTeamName'>,
  teamsById: TeamsById,
  team: string | null,
): boolean {
  if (!team) return true;
  return matchTeamLabels(match, teamsById).includes(team);
}

/** Sorted, de-duplicated team labels from these matches (one entry per club label). */
export function teamFilterOptions(
  matches: Pick<Match, 'homeTeamId' | 'awayTeamId' | 'homeTeamName' | 'awayTeamName'>[],
  teamsById: TeamsById,
): string[] {
  const labels = new Set<string>();
  for (const m of matches) {
    for (const label of matchTeamLabels(m, teamsById)) {
      if (label.trim()) labels.add(label);
    }
  }
  const sortKey = (s: string) => s.replace(/^\([^)]*\)\s*/, '');
  return [...labels].sort((a, b) =>
    sortKey(a).localeCompare(sortKey(b), undefined, { sensitivity: 'base' }),
  );
}
