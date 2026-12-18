import { describe, expect, it } from 'vitest';
import { searchClubOptions } from '@/domain/clubSearch';

const options = [
  { id: 'br-d3', name: 'Baton Rouge', conference: 'True South Mens - D3' },
  { id: 'br-d4', name: 'Baton Rouge', conference: 'True South Mens - D4' },
  { id: 'nola', name: 'NOLA', conference: 'True South Mens - D3' },
  { id: 'bm', name: 'Brother Martin', conference: 'Louisiana Rugby - High School Varsity' },
  { id: 'okaloosa', name: 'Okaloosa', conference: 'True South Mens - D4' },
];

describe('searchClubOptions', () => {
  it('returns nothing for a blank query', () => {
    expect(searchClubOptions(options, '  ')).toEqual([]);
  });

  it('matches part of a club name, case-insensitive', () => {
    expect(searchClubOptions(options, 'bat').map((o) => o.id)).toEqual(['br-d3', 'br-d4']);
  });

  it('matches every word against name and conference', () => {
    expect(searchClubOptions(options, 'baton d4').map((o) => o.id)).toEqual(['br-d4']);
    expect(searchClubOptions(options, 'varsity').map((o) => o.id)).toEqual(['bm']);
  });

  it('lists names starting with the query before other matches', () => {
    // "o" starts Okaloosa; NOLA and Baton Rouge only contain it.
    expect(searchClubOptions(options, 'o')[0].id).toBe('okaloosa');
  });

  it('leaves out clubs already selected', () => {
    expect(
      searchClubOptions(options, 'baton', new Set(['br-d3'])).map((o) => o.id),
    ).toEqual(['br-d4']);
  });
});
