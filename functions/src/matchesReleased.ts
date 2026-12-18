/**
 * "Games ready to confirm" email — sent when a Scheduler releases draft
 * matches to teams. One email per recipient per release, listing every
 * released game for their club(s).
 *
 * Recipients per club: registered Team Admins (org members with the
 * teamAdmin role and the club in teamIds) plus the club's Contacts-sheet
 * emails (teams/{id}.contactEmails / contactPeople).
 */
import type { Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { appOrigin, matchAppUrl } from './appLinks';
import { effectiveContactEmailFromUserData } from './contactEmail';
import { appName, formatKickoffDateTime, type EmailBody } from './emailTemplates/shared';

export type ReleasedMatch = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string;
  venueName: string;
};

export type ReleaseEmailItem = {
  match: ReleasedMatch;
  /** The recipient's club in this match. */
  side: 'home' | 'away';
};

export type ReleaseRecipient = { email: string; items: ReleaseEmailItem[] };

/**
 * Group released matches by recipient email (case-insensitive), one entry
 * per match + side, games sorted by kickoff.
 */
export function groupReleaseRecipients(
  matches: ReleasedMatch[],
  emailsByTeam: ReadonlyMap<string, readonly string[]>,
): ReleaseRecipient[] {
  const byEmail = new Map<string, ReleaseRecipient>();
  const seen = new Set<string>();
  for (const match of matches) {
    for (const side of ['home', 'away'] as const) {
      const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId;
      for (const raw of emailsByTeam.get(teamId) ?? []) {
        const email = raw.trim();
        if (!email.includes('@')) continue;
        const key = email.toLowerCase();
        const dedupe = `${key}|${match.id}|${side}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        const entry = byEmail.get(key) ?? { email, items: [] };
        entry.items.push({ match, side });
        byEmail.set(key, entry);
      }
    }
  }
  for (const entry of byEmail.values()) {
    entry.items.sort((a, b) => a.match.kickoffAt.localeCompare(b.match.kickoffAt));
  }
  return [...byEmail.values()];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function gameLine(item: ReleaseEmailItem): { when: string; vs: string; venue: string } {
  const m = item.match;
  const vs =
    item.side === 'home'
      ? `${m.homeTeamName} vs ${m.awayTeamName} (home)`
      : `${m.awayTeamName} @ ${m.homeTeamName} (away)`;
  return {
    when: formatKickoffDateTime(m.kickoffAt),
    vs,
    venue: m.venueName || 'Venue TBD',
  };
}

export function matchesReleasedEmailBody(opts: {
  items: ReleaseEmailItem[];
  teamAdminUrl: string;
}): EmailBody {
  const { items, teamAdminUrl } = opts;
  const n = items.length;
  const app = appName();
  const subject =
    n === 1
      ? `Game ready to confirm: ${gameLine(items[0]).vs.replace(/ \((home|away)\)$/, '')}`
      : `${n} games ready to confirm`;

  const intro =
    n === 1
      ? 'A game for your club has been released. Please confirm the details, or propose a change if something is wrong.'
      : `${n} games for your club have been released. Please confirm the details of each, or propose a change if something is wrong.`;

  const text = [
    intro,
    '',
    ...items.flatMap((item) => {
      const g = gameLine(item);
      return [
        `- ${g.when}: ${g.vs}`,
        `  Venue: ${g.venue}`,
        `  Open: ${matchAppUrl(item.match.id)}`,
      ];
    }),
    '',
    `Confirm in ${app}: ${teamAdminUrl}`,
    '',
    'Referees are assigned after both clubs confirm.',
  ].join('\n');

  const rows = items
    .map((item) => {
      const g = gameLine(item);
      return `<tr>
  <td style="padding:8px;border-bottom:1px solid #e5e7eb;white-space:nowrap;vertical-align:top;">${escapeHtml(g.when)}</td>
  <td style="padding:8px;border-bottom:1px solid #e5e7eb;vertical-align:top;">
    <a href="${escapeHtml(matchAppUrl(item.match.id))}" style="color:#1a56db;">${escapeHtml(g.vs)}</a><br/>
    <span style="color:#757575;font-size:13px;">${escapeHtml(g.venue)}</span>
  </td>
</tr>`;
    })
    .join('\n');

  const html = `<p>${escapeHtml(intro)}</p>
<table style="border-collapse:collapse;width:100%;max-width:640px;font-size:14px;">
<thead><tr>
  <th align="left" style="padding:8px;border-bottom:2px solid #000;">When</th>
  <th align="left" style="padding:8px;border-bottom:2px solid #000;">Game</th>
</tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p>
  <a href="${escapeHtml(teamAdminUrl)}" style="display:inline-block;background-color:#000;color:#fff;padding:12px 24px;text-decoration:none;border-radius:4px;margin:16px 0;">
    Confirm in ${escapeHtml(app)}
  </a>
</p>
<p style="color:#757575;font-size:13px;">Referees are assigned after both clubs confirm. If you are not signed in, you will be asked to log in first.</p>`;

  return { subject, text, html };
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function collectTeamDocEmails(data: Record<string, unknown> | undefined): string[] {
  if (!data) return [];
  const out: string[] = [];
  if (Array.isArray(data.contactEmails)) {
    for (const e of data.contactEmails) out.push(String(e ?? ''));
  }
  if (Array.isArray(data.contactPeople)) {
    for (const p of data.contactPeople) {
      if (p && typeof p === 'object') {
        out.push(String((p as Record<string, unknown>).email ?? ''));
      }
    }
  }
  return out.map((e) => e.trim()).filter((e) => e.includes('@'));
}

export type NotifyMatchesReleasedResult = {
  matches: number;
  emailsSent: number;
  warnings: string[];
};

/** Load released matches + recipients and enqueue one email per recipient. */
export async function notifyMatchesReleased(opts: {
  db: Firestore;
  orgId: string;
  matchIds: string[];
  enqueue: (mail: {
    to: string;
    subject: string;
    text: string;
    html: string;
    event: string;
  }) => Promise<unknown>;
}): Promise<NotifyMatchesReleasedResult> {
  const { db, orgId, enqueue } = opts;
  const ids = [...new Set(opts.matchIds.map((id) => id.trim()).filter(Boolean))];
  const warnings: string[] = [];
  if (ids.length === 0) return { matches: 0, emailsSent: 0, warnings };

  const snaps = await db.getAll(
    ...ids.map((id) => db.doc(`orgs/${orgId}/matches/${id}`)),
  );
  const matches: ReleasedMatch[] = [];
  for (const snap of snaps) {
    const d = snap.data();
    if (!snap.exists || !d) {
      warnings.push(`Match ${snap.id} not found`);
      continue;
    }
    const status = asString(d.status);
    if (status === 'draft' || status === 'cancelled' || !d.releasedAt) {
      warnings.push(`Match ${snap.id} is not released (status ${status})`);
      continue;
    }
    matches.push({
      id: snap.id,
      homeTeamId: asString(d.homeTeamId),
      awayTeamId: asString(d.awayTeamId),
      homeTeamName: asString(d.homeTeamName),
      awayTeamName: asString(d.awayTeamName),
      kickoffAt: asString(d.kickoffAt),
      venueName: asString(d.venueName),
    });
  }
  if (matches.length === 0) return { matches: 0, emailsSent: 0, warnings };

  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.homeTeamId, m.awayTeamId]).filter(Boolean)),
  ];
  const emailsByTeam = new Map<string, string[]>();
  const addEmail = (teamId: string, email: string) => {
    const list = emailsByTeam.get(teamId) ?? [];
    list.push(email);
    emailsByTeam.set(teamId, list);
  };

  // Contacts-sheet emails on each team doc.
  const teamSnaps = await db.getAll(
    ...teamIds.map((id) => db.doc(`orgs/${orgId}/teams/${id}`)),
  );
  for (const snap of teamSnaps) {
    for (const e of collectTeamDocEmails(snap.data() as Record<string, unknown> | undefined)) {
      addEmail(snap.id, e);
    }
  }

  // Registered Team Admins linked to these clubs.
  const teamIdSet = new Set(teamIds);
  const adminSnap = await db
    .collection(`orgs/${orgId}/members`)
    .where('roles', 'array-contains', 'teamAdmin')
    .get();
  const adminLinks: Array<{ uid: string; teams: string[] }> = [];
  for (const doc of adminSnap.docs) {
    const memberTeams = Array.isArray(doc.data().teamIds)
      ? (doc.data().teamIds as unknown[]).map(String).filter((t) => teamIdSet.has(t))
      : [];
    if (memberTeams.length > 0) adminLinks.push({ uid: doc.id, teams: memberTeams });
  }
  if (adminLinks.length > 0) {
    const userSnaps = await db.getAll(
      ...adminLinks.map((a) => db.doc(`users/${a.uid}`)),
    );
    userSnaps.forEach((snap, i) => {
      const email = effectiveContactEmailFromUserData(
        snap.data() as Record<string, unknown> | undefined,
      );
      if (!email) {
        warnings.push(`Team Admin ${snap.id} has no contact email`);
        return;
      }
      for (const t of adminLinks[i].teams) addEmail(t, email);
    });
  }

  for (const t of teamIds) {
    if (!emailsByTeam.has(t)) warnings.push(`No Team Admin or contact email for ${t}`);
  }

  const recipients = groupReleaseRecipients(matches, emailsByTeam);
  const teamAdminUrl = `${appOrigin()}/team-admin`;
  let emailsSent = 0;
  for (const r of recipients) {
    try {
      const body = matchesReleasedEmailBody({ items: r.items, teamAdminUrl });
      await enqueue({ to: r.email, ...body, event: 'matches_released' });
      emailsSent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      logger.warn('matches_released email failed', { message });
      warnings.push(`Failed to email a recipient: ${message}`);
    }
  }
  logger.info('notifyMatchesReleased', {
    orgId,
    matches: matches.length,
    emailsSent,
    warnings: warnings.length,
  });
  return { matches: matches.length, emailsSent, warnings };
}
