import { describe, expect, it } from 'vitest';
import {
  groupReleaseRecipients,
  matchesReleasedEmailBody,
  type ReleasedMatch,
} from './matchesReleased';

const m = (id: string, home: string, away: string, kickoffAt: string): ReleasedMatch => ({
  id,
  homeTeamId: `t_${home.toLowerCase()}`,
  awayTeamId: `t_${away.toLowerCase()}`,
  homeTeamName: home,
  awayTeamName: away,
  kickoffAt,
  venueName: `${home} Park`,
});

const later = m('m2', 'NOLA', 'Jackson', '2027-01-16T19:00:00.000Z');
const sooner = m('m1', 'Jackson', 'NOLA', '2027-01-09T19:00:00.000Z');
const other = m('m3', 'Mobile', 'Pensacola', '2027-01-09T19:00:00.000Z');

describe('groupReleaseRecipients', () => {
  it('sends one entry per person with their club games sorted by kickoff', () => {
    const emails = new Map([
      ['t_nola', ['Admin@nola.example', 'contact@nola.example']],
      ['t_jackson', ['jack@example.com']],
    ]);
    const out = groupReleaseRecipients([later, sooner, other], emails);
    const nola = out.find((r) => r.email === 'Admin@nola.example')!;
    expect(nola.items.map((i) => [i.match.id, i.side])).toEqual([
      ['m1', 'away'],
      ['m2', 'home'],
    ]);
    expect(out.map((r) => r.email).sort()).toEqual([
      'Admin@nola.example',
      'contact@nola.example',
      'jack@example.com',
    ]);
  });

  it('merges the same email listed twice, ignoring case', () => {
    const emails = new Map([
      ['t_nola', ['a@x.example', 'A@X.example']],
      ['t_jackson', ['a@x.example']],
    ]);
    const out = groupReleaseRecipients([sooner], emails);
    expect(out).toHaveLength(1);
    // Same person admins both clubs in this game: one line per side.
    expect(out[0].items.map((i) => i.side).sort()).toEqual(['away', 'home']);
  });

  it('skips clubs with no emails and invalid addresses', () => {
    const out = groupReleaseRecipients([other], new Map([['t_mobile', ['not-an-email']]]));
    expect(out).toEqual([]);
  });
});

describe('matchesReleasedEmailBody', () => {
  it('names the game in the subject when there is one', () => {
    const body = matchesReleasedEmailBody({
      items: [{ match: sooner, side: 'home' }],
      teamAdminUrl: 'https://app.example/team-admin',
    });
    expect(body.subject).toBe('Game ready to confirm: Jackson vs NOLA');
    expect(body.text).toContain('Jackson vs NOLA (home)');
    expect(body.text).toContain('https://app.example/team-admin');
  });

  it('counts games in the subject and escapes HTML', () => {
    const body = matchesReleasedEmailBody({
      items: [
        { match: { ...sooner, homeTeamName: '<b>Jackson</b>' }, side: 'away' },
        { match: later, side: 'home' },
      ],
      teamAdminUrl: 'https://app.example/team-admin',
    });
    expect(body.subject).toBe('2 games ready to confirm');
    expect(body.html).toContain('&lt;b&gt;Jackson&lt;/b&gt;');
    expect(body.html).not.toContain('<b>Jackson</b>');
  });
});
