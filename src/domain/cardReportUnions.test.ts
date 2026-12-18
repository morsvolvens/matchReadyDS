import { describe, expect, it } from 'vitest';
import { IS_DSRRS } from '@/config/brand';
import {
  CARD_REPORT_UNIONS,
  COMPETITION_UNION_LABELS,
  defaultCompetitionUnion,
} from '@/domain/reports';
import { competitionForGender } from '@/domain/competitions';
import type { Match } from '@/domain/types';

const m = (competition: string) => ({ competition }) as Match;

describe.runIf(IS_DSRRS)('DSRRS card report unions', () => {
  it('offers only DSRRS unions, with no Texas labels', () => {
    expect(COMPETITION_UNION_LABELS.true_south_club).toMatch(/True South Rugby Union/);
    expect(COMPETITION_UNION_LABELS.dsrrs_youth).toMatch(/Louisiana Rugby/);
    expect(CARD_REPORT_UNIONS).toEqual([
      'true_south_club',
      'dsrrs_youth',
      'dsrrs_other',
    ]);
    for (const u of CARD_REPORT_UNIONS) {
      expect(COMPETITION_UNION_LABELS[u]).not.toMatch(/texas|lone ?star/i);
    }
  });

  it('pre-fills the union from the game competition', () => {
    expect(defaultCompetitionUnion(m('True South Mens - D3'))).toBe('true_south_club');
    expect(defaultCompetitionUnion(m('Louisiana Rugby - High School Varsity'))).toBe(
      'dsrrs_youth',
    );
    expect(defaultCompetitionUnion(m('Louisiana Rugby - High School JV'))).toBe('dsrrs_youth');
    expect(defaultCompetitionUnion(m('True South Womens - D2'))).toBe('true_south_club');
    expect(defaultCompetitionUnion(m('Mardi Gras Sevens'))).toBe('dsrrs_other');
    expect(defaultCompetitionUnion(m(''))).toBe('true_south_club');
  });

  it('labels a blank competition without Lonestar', () => {
    expect(competitionForGender('men')).toBe('Men (no competition)');
    expect(competitionForGender('women')).toBe('Women (no competition)');
  });
});
