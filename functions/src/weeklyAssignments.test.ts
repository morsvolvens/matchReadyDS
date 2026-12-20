import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  centralMidnightUtc,
  dayMonth,
  fixtureLabel,
  parseWeeklyEmailRows,
  renderWeeklyEmail,
  richText,
  shortTime,
  upcomingSaturday,
  upcomingWeekend,
  weekendFromSaturday,
  type ReportMatch,
} from './weeklyAssignments';

describe('weekly assignments dates (Central time)', () => {
  it('Monday morning points at the coming Saturday–Sunday', () => {
    // Mon Nov 16 2026, 8:00 AM CST = 14:00 UTC
    const { start, end } = upcomingWeekend(new Date('2026-11-16T14:00:00Z'));
    expect(start.toISOString()).toBe('2026-11-21T06:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-23T06:00:00.000Z');
  });

  it('handles daylight saving (CDT is UTC-5)', () => {
    const { start } = upcomingWeekend(new Date('2026-04-13T13:00:00Z'));
    expect(start.toISOString()).toBe('2026-04-18T05:00:00.000Z');
    expect(centralMidnightUtc(2026, 3, 8).toISOString()).toBe('2026-03-08T06:00:00.000Z');
  });

  it('on a Sunday it is the current weekend', () => {
    const { start } = upcomingWeekend(new Date('2026-11-22T18:00:00Z'));
    expect(start.toISOString()).toBe('2026-11-21T06:00:00.000Z');
  });

  it('formats like the DSRRS email', () => {
    expect(dayMonth('2026-11-21T17:00:00.000Z')).toBe('21 Nov');
    expect(shortTime('2026-11-21T17:00:00.000Z')).toBe('11am');
    expect(shortTime('2026-11-21T19:30:00.000Z')).toBe('1:30pm');
  });
});

describe('weekly email sheet tab', () => {
  it('reads repeated fields, switches and email lists', () => {
    const s = parseWeeklyEmailRows([
      ['field', 'value'],
      ['enabled', 'TRUE'],
      ['to', 'society@example.com'],
      ['bcc', 'a@example.com, b@example.com'],
      ['bcc', 'c@example.com'],
      ['Reply to', 'society@example.com'],
      ['reminder', 'One'],
      ['reminder', 'Two'],
      ['weeks_ahead', '3'],
      ['intro', ''],
    ]);
    expect(s.enabled).toBe(true);
    expect(s.bcc).toEqual(['a@example.com', 'b@example.com', 'c@example.com']);
    expect(s.replyTo).toBe('society@example.com');
    expect(s.reminders).toEqual(['One', 'Two']);
    expect(s.intro).toEqual([]);
    expect(s.weeksAhead).toBe(3);
  });

  it('is off unless enabled says so', () => {
    expect(parseWeeklyEmailRows([['to', 'x@example.com']]).enabled).toBe(false);
  });

  it('escapes HTML and links emails', () => {
    expect(richText('**Two** <b> ask x@example.com')).toBe(
      '<strong>Two</strong> &lt;b&gt; ask <a href="mailto:x@example.com" style="color:#1a56db;">x@example.com</a>',
    );
  });
});

const match = (over: Partial<ReportMatch>): ReportMatch => ({
  id: 'm',
  kickoffAt: '2026-11-21T17:00:00.000Z',
  homeTeamName: 'Home',
  awayTeamName: 'Away',
  status: 'crew_confirmed',
  referee: { kind: 'unassigned' },
  assistants: [],
  ...over,
});

describe('weekly email render', () => {
  it('never shows an official who has not accepted', () => {
    const email = renderWeeklyEmail({
      settings: parseWeeklyEmailRows([['subject', 'DSRRS Referee Assignments']]),
      weekendStart: new Date('2026-11-21T06:00:00Z'),
      thisWeekend: [match({ referee: { kind: 'awaiting' } })],
      later: [],
    });
    expect(email.subject).toBe('DSRRS Referee Assignments (Nov 21)');
    expect(email.text).toContain('Assigned, awaiting acceptance');
    expect(fixtureLabel(match({ gender: 'women' }), true)).toBe('Away @ Home - Women 11am');
  });

  it('writes a preview file when PREVIEW_OUT is set', () => {
    const out = process.env.PREVIEW_OUT;
    if (!out) return;
    const settings = parseWeeklyEmailRows([
      ['enabled', 'TRUE'],
      ['subject', 'DSRRS Referee Assignments'],
      ['intro', 'Week twelve of the fall season. **Sample note** for this week.'],
      ['reminder', 'Crowd restraints and technical zones must be set up. Matches **WILL NOT** begin without them.'],
      ['reminder', 'ALL participants MUST be CIPP\'ed for a sanctioned match.'],
      ['before_games', 'Below are this week\'s referee assignments. Please contact your assigned referee **NO LATER than Wednesday** evening to confirm time and location.'],
      ['fees_heading', '2026 Fee structure'],
      ['fee', '15\'s match fee - $130'],
      ['fee', 'Assistant Referees - $35 each'],
      ['sign_off', 'Kind regards'],
      ['sign_off', 'Assignments Officer'],
    ]);
    const email = renderWeeklyEmail({
      settings,
      weekendStart: new Date('2026-11-21T06:00:00Z'),
      appUrl: 'https://dsrrs-matchready-test.web.app',
      thisWeekend: [
        match({
          homeTeamName: 'Krewe',
          awayTeamName: 'Coyotes',
          referee: { kind: 'confirmed', officials: [{ name: 'Sample Referee', email: 'ref@example.com' }] },
          assistants: ['Sample AR'],
        }),
        match({ homeTeamName: 'PCB', awayTeamName: 'Mobile', kickoffAt: '2026-11-21T19:00:00.000Z', referee: { kind: 'awaiting' } }),
        match({ homeTeamName: 'Birmingham', awayTeamName: 'Atlanta Old White', gender: 'women', kickoffAt: '2026-11-22T19:00:00.000Z' }),
      ],
      later: [
        match({ homeTeamName: 'Columbus', awayTeamName: 'Montgomery', kickoffAt: '2026-12-05T19:00:00.000Z' }),
        match({ homeTeamName: 'Battleship', awayTeamName: 'Halfmoon\'s', kickoffAt: '2026-12-12T19:00:00.000Z' }),
      ],
    });
    writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>${email.subject}</title>${email.html}`);
  });
});

describe('weekendFromSaturday', () => {
  it('spans Saturday 00:00 to Monday 00:00 Central', () => {
    const w = weekendFromSaturday('2027-01-16')!;
    expect(w.start.toISOString()).toBe('2027-01-16T06:00:00.000Z');
    expect(w.end.toISOString()).toBe('2027-01-18T06:00:00.000Z');
  });

  it('rejects non-Saturdays and bad dates', () => {
    expect(weekendFromSaturday('2027-01-17')).toBeUndefined();
    expect(weekendFromSaturday('2027-02-30')).toBeUndefined();
    expect(weekendFromSaturday('next week')).toBeUndefined();
  });

  it('upcomingSaturday matches the Monday job weekend', () => {
    // Monday Jan 11, 2027, 8 AM Central
    expect(upcomingSaturday(new Date('2027-01-11T14:00:00Z'))).toBe('2027-01-16');
  });
});
