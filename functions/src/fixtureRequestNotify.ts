/**
 * Email schedulers (assigners) plus any extra addresses (e.g. the society
 * inbox, param FIXTURE_REQUEST_NOTIFY_EMAILS) when a Team Admin submits a
 * fixture request. Mirrors the Team Admin request email.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { schedulerFixtureRequestsUrl } from './appLinks';
import { effectiveContactEmailFromUserData } from './contactEmail';
import { fixtureRequestEmailBody } from './emailTemplates';

/** Split a comma/semicolon/space separated list into lower-case emails. */
export function parseEmailList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(/[,;\s]+/)
    .map((v) => v.trim().toLowerCase())
    .filter((v) => v.includes('@'));
}

export async function notifyFixtureRequest(opts: {
  db: Firestore;
  orgId: string;
  request: Record<string, unknown>;
  extraEmails: string[];
  enqueue: (mail: {
    to: string;
    subject: string;
    text: string;
    html: string;
    uid?: string;
    event: string;
  }) => Promise<string>;
}): Promise<number> {
  const { db, orgId, request } = opts;
  if (request.status !== 'pending') return 0;

  const recipients = new Map<string, string | undefined>(); // email → uid
  const members = await db.collection(`orgs/${orgId}/members`).get();
  for (const doc of members.docs) {
    const roles = Array.isArray(doc.data().roles) ? (doc.data().roles as string[]) : [];
    if (!roles.includes('assigner')) continue;
    const user = await db.doc(`users/${doc.id}`).get();
    const email = effectiveContactEmailFromUserData(
      (user.data() ?? {}) as Record<string, unknown>,
    );
    if (email) recipients.set(email.trim().toLowerCase(), doc.id);
  }
  for (const email of opts.extraEmails) {
    if (!recipients.has(email)) recipients.set(email, undefined);
  }

  const str = (k: string) => (typeof request[k] === 'string' ? (request[k] as string) : '');
  const mail = fixtureRequestEmailBody({
    homeTeamName: str('homeTeamName') || 'Home TBD',
    awayTeamName: str('awayTeamName') || 'Away TBD',
    kickoffAt: str('kickoffAt'),
    venueName: str('venueName') || 'TBD',
    venueAddress: str('venueAddress'),
    competition: str('competition'),
    notes: str('notes'),
    requesterName: str('requesterName') || 'A Team Admin',
    reviewUrl: schedulerFixtureRequestsUrl(),
  });

  let sent = 0;
  for (const [email, uid] of recipients) {
    try {
      await opts.enqueue({ to: email, ...mail, uid, event: 'fixture_request' });
      sent += 1;
    } catch (err) {
      logger.warn('fixture request notify failed', { uid, err: String(err) });
    }
  }
  return sent;
}
