import type { ConferenceTeamOption } from '@/ui/ConferenceTeamPicker';

const MAX_RESULTS = 8;

/** Clubs whose name or conference contains every word typed (case-insensitive). */
export function searchClubOptions(
  options: ConferenceTeamOption[],
  query: string,
  excludeIds: ReadonlySet<string> = new Set(),
): ConferenceTeamOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return options
    .filter((o) => !excludeIds.has(o.id))
    .filter((o) => {
      const hay = `${o.name} ${o.conference}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => {
      // Names that start with the first word come first.
      const aStart = a.name.toLowerCase().startsWith(words[0]) ? 0 : 1;
      const bStart = b.name.toLowerCase().startsWith(words[0]) ? 0 : 1;
      return (
        aStart - bStart ||
        a.name.localeCompare(b.name) ||
        a.conference.localeCompare(b.conference)
      );
    })
    .slice(0, MAX_RESULTS);
}
