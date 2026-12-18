import { describe, expect, it } from 'vitest';
import {
  competitionOptionsFromSchedule,
  levelAndGenderFromCompetition,
} from '@/domain/competitions';

describe('competitionOptionsFromSchedule', () => {
  const base = {
    orgCompetitions: ['Lonestar Women', 'Lonestar Men'],
    teamCompetitions: ['True South Mens - D3', 'VENUE', 'Lonestar Men', undefined],
    matchCompetitions: [
      'Louisiana Rugby - High School Varsity',
      'true south mens - d3',
      '',
      'True South Womens - D2',
    ],
  };

  it('uses synced competitions, sorted and deduped, without Lonestar or venues', () => {
    expect(competitionOptionsFromSchedule({ ...base, deployOrgId: 'dsrrs' })).toEqual([
      'Louisiana Rugby - High School Varsity',
      'True South Mens - D3',
      'True South Womens - D2',
    ]);
  });

  it('keeps Lonestar names for the lonestar org', () => {
    expect(
      competitionOptionsFromSchedule({ ...base, deployOrgId: 'lonestar' }),
    ).toContain('Lonestar Men');
  });

  it('falls back to the org list when nothing is synced', () => {
    expect(
      competitionOptionsFromSchedule({
        orgCompetitions: ['Lonestar Men', 'Gulf Coast Cup'],
        teamCompetitions: [],
        matchCompetitions: [],
        deployOrgId: 'dsrrs',
      }),
    ).toEqual(['Gulf Coast Cup']);
  });
});


describe('levelAndGenderFromCompetition', () => {
  it('reads division and gender from True South names', () => {
    expect(levelAndGenderFromCompetition('True South Womens - D2')).toEqual({ level: 'D2', gender: 'women' });
    expect(levelAndGenderFromCompetition('True South Mens - D3')).toEqual({ level: 'D3', gender: 'men' });
  });

  it('uses Tier 1 and the club gender when the name has neither', () => {
    expect(levelAndGenderFromCompetition('Louisiana Rugby - High School Varsity')).toEqual({ level: 'Tier 1', gender: 'men' });
    expect(levelAndGenderFromCompetition('Gulf Coast 7s', 'women')).toEqual({ level: 'Tier 1', gender: 'women' });
  });

  it('lets the competition name win over the club gender', () => {
    expect(levelAndGenderFromCompetition('True South Mens - D4', 'women').gender).toBe('men');
  });
});
