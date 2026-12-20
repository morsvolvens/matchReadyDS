import { describe, expect, it } from 'vitest';
import { fixtureRequestEmailBody } from './emailTemplates';
import { notifyFixtureRequest, parseEmailList } from './fixtureRequestNotify';

type Doc = { id: string; data: () => Record<string, unknown> };

function fakeDb(members: Doc[], users: Record<string, Record<string, unknown>>) {
  return {
    collection: () => ({ get: async () => ({ docs: members }) }),
    doc: (path: string) => ({
      get: async () => ({ data: () => users[path.replace('users/', '')] }),
    }),
  } as never;
}

const request = {
  status: 'pending',
  requesterName: 'Pat Admin',
  homeTeamName: '(PC) Pensacola',
  awayTeamName: '(NOL) New Orleans',
  kickoffAt: '2027-01-16T19:00:00.000Z',
  venueName: 'Ashton Brosnaham <Field 2>',
  venueAddress: '',
  competition: 'True South Mens - D2',
};

describe('fixture request email', () => {
  it('lists teams, date, kickoff, venue and a review link, escaping HTML', () => {
    const mail = fixtureRequestEmailBody({ ...request, reviewUrl: 'https://x.test/r' });
    expect(mail.subject).toContain('(PC) Pensacola v (NOL) New Orleans');
    expect(mail.text).toContain('When: Sat, Jan 16, 2027, 1:00 PM');
    expect(mail.text).toContain('Venue: Ashton Brosnaham <Field 2>');
    expect(mail.text).toContain('https://x.test/r');
    expect(mail.text).not.toContain('Address:');
    expect(mail.html).toContain('Ashton Brosnaham &lt;Field 2&gt;');
  });

  it('parses the extra address list', () => {
    expect(parseEmailList(' A@x.org, b@y.org;junk ')).toEqual(['a@x.org', 'b@y.org']);
    expect(parseEmailList('')).toEqual([]);
  });

  it('emails every assigner once plus extra addresses', async () => {
    const members: Doc[] = [
      { id: 'u1', data: () => ({ roles: ['assigner'] }) },
      { id: 'u2', data: () => ({ roles: ['official'] }) },
      { id: 'u3', data: () => ({ roles: ['assigner', 'official'] }) },
    ];
    const users = {
      u1: { email: 'thomas@x.org' },
      u2: { email: 'ref@x.org' },
      u3: { email: 'society@x.org' },
    };
    const sent: string[] = [];
    const n = await notifyFixtureRequest({
      db: fakeDb(members, users),
      orgId: 'dsrrs',
      request,
      extraEmails: ['society@x.org', 'inbox@x.org'],
      enqueue: async (m) => {
        sent.push(m.to);
        return 'id';
      },
    });
    expect(n).toBe(3);
    expect(sent.sort()).toEqual(['inbox@x.org', 'society@x.org', 'thomas@x.org']);
  });

  it('skips requests that are not pending', async () => {
    const n = await notifyFixtureRequest({
      db: fakeDb([], {}),
      orgId: 'dsrrs',
      request: { ...request, status: 'approved' },
      extraEmails: ['inbox@x.org'],
      enqueue: async () => 'id',
    });
    expect(n).toBe(0);
  });
});
