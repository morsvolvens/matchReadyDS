import { describe, expect, it } from 'vitest';
import { matchHasTeam, teamFilterOptions } from './teamFilter';

const m = (home: string, away: string) => ({
  homeTeamId: `id-${home}`,
  awayTeamId: `id-${away}`,
  homeTeamName: home,
  awayTeamName: away,
});

describe('team filter', () => {
  const matches = [
    m('(BR) Baton Rouge', '(NOL) New Orleans'),
    m('(NOL) New Orleans', '(PC) Pensacola'),
    m('(BR) Baton Rouge', '(A) All Blacks'),
  ];
  const teams = new Map();

  it('lists each team once, sorted by name (ignoring the code)', () => {
    expect(teamFilterOptions(matches, teams)).toEqual([
      '(A) All Blacks',
      '(BR) Baton Rouge',
      '(NOL) New Orleans',
      '(PC) Pensacola',
    ]);
  });

  it('matches home or away games', () => {
    const nola = matches.filter((x) => matchHasTeam(x, teams, '(NOL) New Orleans'));
    expect(nola).toHaveLength(2);
    expect(matches.filter((x) => matchHasTeam(x, teams, null))).toHaveLength(3);
  });
});
