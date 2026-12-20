/**
 * Weekly assignments email (DSRRS): every Monday, email the coming weekend's
 * referee assignments plus the remaining schedule to a mailing list.
 *
 * Wording and recipients live in the schedule Sheet's "Weekly email" tab
 * (two columns: field | value), so the assignments officer can edit them
 * without a deploy and so no personal addresses live in this public repo.
 *
 *   enabled       TRUE / FALSE (off-season switch)
 *   to            visible recipient (e.g. the society inbox)
 *   bcc           one row per hidden recipient
 *   reply_to      where replies go
 *   subject       e.g. "DSRRS Referee Assignments" → "… (Nov 21)"
 *   intro         paragraph(s) at the top: this week's note
 *   reminder      numbered list item(s)
 *   before_games  paragraph(s) after the reminders
 *   fees_heading  heading above the fee lines
 *   fee           one line each
 *   weeks_ahead   how many weekends of remaining schedule (default 6)
 *   sign_off      closing line(s), e.g. "Kind regards" then "Thomas"
 *
 * Text may use **bold**. Email addresses and https links become links.
 * Crew names follow the app's visibility rule: an official's name and
 * email show only after they have accepted.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { google } from 'googleapis';
import { effectiveContactEmailFromUserData } from './contactEmail';

export const WEEKLY_EMAIL_TAB = 'Weekly email';
const TZ = 'America/Chicago';

// ---------------------------------------------------------------- settings

export type WeeklyEmailSettings = {
  enabled: boolean;
  to: string[];
  bcc: string[];
  replyTo?: string;
  subject: string;
  intro: string[];
  reminders: string[];
  beforeGames: string[];
  feesHeading?: string;
  fees: string[];
  weeksAhead: number;
  signOff: string[];
};

/** Parse "Weekly email" tab rows ([field, value, …]) into settings. */
export function parseWeeklyEmailRows(rows: string[][]): WeeklyEmailSettings {
  const values = new Map<string, string[]>();
  for (const row of rows) {
    const key = String(row[0] ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    const value = String(row[1] ?? '').trim();
    if (!key || key === 'field' || !value) continue;
    values.set(key, [...(values.get(key) ?? []), value]);
  }
  const all = (k: string) => values.get(k) ?? [];
  const one = (k: string) => all(k)[0];
  const emails = (k: string) =>
    all(k)
      .flatMap((v) => v.split(/[,;\s]+/))
      .map((v) => v.trim())
      .filter((v) => v.includes('@'));
  const weeks = Number.parseInt(one('weeks_ahead') ?? '', 10);
  return {
    enabled: /^(true|yes|on|1)$/i.test(one('enabled') ?? ''),
    to: emails('to'),
    bcc: emails('bcc'),
    replyTo: emails('reply_to')[0],
    subject: one('subject') || 'Referee Assignments',
    intro: all('intro'),
    reminders: all('reminder'),
    beforeGames: all('before_games'),
    feesHeading: one('fees_heading'),
    fees: all('fee'),
    weeksAhead: Number.isFinite(weeks) && weeks >= 0 ? Math.min(weeks, 26) : 6,
    signOff: all('sign_off'),
  };
}

export async function readWeeklyEmailSettings(
  serviceAccountJson: string,
  sheetId: string,
): Promise<WeeklyEmailSettings> {
  const credentials = JSON.parse(serviceAccountJson) as {
    client_email: string;
    private_key: string;
  };
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${WEEKLY_EMAIL_TAB}'!A:B`,
    majorDimension: 'ROWS',
  });
  return parseWeeklyEmailRows((res.data.values as string[][]) ?? []);
}

// ------------------------------------------------------------- dates (CT)

function zonedParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    weekday: 'short',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    y: Number(get('year')),
    m: Number(get('month')),
    d: Number(get('day')),
    h: Number(get('hour')),
    min: Number(get('minute')),
    s: Number(get('second')),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
      get('weekday'),
    ),
  };
}

/** UTC instant of local midnight (Central time) on y-m-d. */
export function centralMidnightUtc(y: number, m: number, d: number): Date {
  let t = Date.UTC(y, m - 1, d);
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(t));
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    t -= asUtc - Date.UTC(y, m - 1, d);
  }
  return new Date(t);
}

/**
 * The coming weekend in Central time: Saturday 00:00 to Monday 00:00.
 * On a Saturday or Sunday it is the current weekend.
 */
export function upcomingWeekend(now: Date): { start: Date; end: Date } {
  const p = zonedParts(now);
  const offset = p.weekday === 0 ? -1 : (6 - p.weekday + 7) % 7;
  const sat = new Date(Date.UTC(p.y, p.m - 1, p.d + offset));
  const mon = new Date(Date.UTC(p.y, p.m - 1, p.d + offset + 2));
  return {
    start: centralMidnightUtc(
      sat.getUTCFullYear(),
      sat.getUTCMonth() + 1,
      sat.getUTCDate(),
    ),
    end: centralMidnightUtc(
      mon.getUTCFullYear(),
      mon.getUTCMonth() + 1,
      mon.getUTCDate(),
    ),
  };
}

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts });

/** "21 Nov" */
export function dayMonth(iso: string): string {
  const d = new Date(iso);
  const day = fmt({ day: 'numeric' }).format(d);
  const month = fmt({ month: 'short' }).format(d);
  return `${day} ${month}`;
}

/** "11am", "1:30pm" */
export function shortTime(iso: string): string {
  const p = zonedParts(new Date(iso));
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  const suffix = p.h < 12 ? 'am' : 'pm';
  return p.min === 0
    ? `${h12}${suffix}`
    : `${h12}:${String(p.min).padStart(2, '0')}${suffix}`;
}

/** "Nov 21" for the subject line. */
export function monthDay(date: Date): string {
  return fmt({ month: 'short', day: 'numeric' }).format(date);
}

function centralDateKey(iso: string): string {
  const p = zonedParts(new Date(iso));
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** Saturday (Central) of the weekend a kickoff belongs to, as YYYY-MM-DD. */
function weekendKey(iso: string): string {
  const p = zonedParts(new Date(iso));
  const back = p.weekday === 0 ? 1 : p.weekday === 6 ? 0 : -(6 - p.weekday);
  const sat = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
  return sat.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------- matches

export type ReportOfficial = { name: string; email?: string };

export type ReportMatch = {
  id: string;
  kickoffAt: string;
  homeTeamName: string;
  awayTeamName: string;
  gender?: string;
  title?: string;
  matchType?: string;
  status: string;
  /** Referee (MO) slot: accepted officials, or why none is shown. */
  referee:
    | { kind: 'confirmed'; officials: ReportOfficial[] }
    | { kind: 'awaiting' }
    | { kind: 'unassigned' };
  /** Accepted assistant referees / 4th official, by name. */
  assistants: string[];
};

type RawAssignment = { userId?: string; userName?: string; status?: string };

function assignments(slot: unknown): RawAssignment[] {
  const list = Array.isArray(slot) ? slot : slot ? [slot] : [];
  return list.filter(
    (a): a is RawAssignment => Boolean(a) && typeof a === 'object',
  );
}

const ACTIVE = (a: RawAssignment) =>
  Boolean(a.userId) &&
  a.status !== 'empty' &&
  a.status !== 'declined' &&
  a.status !== 'released';

/** Statuses left out of the email: not yet released, or called off. */
const HIDDEN_STATUSES = new Set(['draft', 'cancelled']);

export async function loadReportMatches(
  db: Firestore,
  orgId: string,
  fromIso: string,
  toIso: string,
): Promise<ReportMatch[]> {
  const snap = await db
    .collection(`orgs/${orgId}/matches`)
    .where('kickoffAt', '>=', fromIso)
    .where('kickoffAt', '<', toIso)
    .orderBy('kickoffAt')
    .get();

  const userCache = new Map<string, string | undefined>();
  const emailFor = async (uid: string) => {
    if (!userCache.has(uid)) {
      const u = await db.doc(`users/${uid}`).get();
      userCache.set(
        uid,
        u.exists ? effectiveContactEmailFromUserData(u.data()!) || undefined : undefined,
      );
    }
    return userCache.get(uid);
  };

  const out: ReportMatch[] = [];
  for (const doc of snap.docs) {
    const m = doc.data();
    const status = String(m.status ?? '');
    if (HIDDEN_STATUSES.has(status)) continue;
    const crew = (m.crew ?? {}) as Record<string, unknown>;
    const mo = assignments(crew.mo).filter(ACTIVE);
    const moConfirmed = mo.filter((a) => a.status === 'confirmed');

    let referee: ReportMatch['referee'];
    if (moConfirmed.length > 0) {
      const officials: ReportOfficial[] = [];
      for (const a of moConfirmed) {
        officials.push({
          name: String(a.userName ?? '').trim() || 'Referee',
          email: a.userId ? await emailFor(a.userId) : undefined,
        });
      }
      referee = { kind: 'confirmed', officials };
    } else {
      referee = mo.length > 0 ? { kind: 'awaiting' } : { kind: 'unassigned' };
    }

    // Other crew only once the referee has accepted (the app's team-visibility rule).
    const assistants =
      referee.kind === 'confirmed'
        ? (['ar1', 'ar2', 'no4'] as const).flatMap((slot) =>
            assignments(crew[slot])
              .filter((a) => a.status === 'confirmed' && a.userName)
              .map((a) => String(a.userName).trim()),
          )
        : [];

    out.push({
      id: doc.id,
      kickoffAt: String(m.kickoffAt ?? ''),
      homeTeamName: String(m.homeTeamName ?? '').trim() || 'TBD',
      awayTeamName: String(m.awayTeamName ?? '').trim() || 'TBD',
      gender: typeof m.gender === 'string' ? m.gender : undefined,
      title: typeof m.title === 'string' && m.title.trim() ? m.title.trim() : undefined,
      matchType:
        typeof m.matchType === 'string' && m.matchType.trim()
          ? m.matchType.trim()
          : undefined,
      status,
      referee,
      assistants,
    });
  }
  return out;
}

// ----------------------------------------------------------------- render

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Escape, then **bold**, emails and https links. */
export function richText(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(
      /\b(https:\/\/[^\s<]+[^\s<.,;:!?)])/g,
      '<a href="$1" style="color:#1a56db;">$1</a>',
    )
    .replace(
      /(^|[\s(])([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
      '$1<a href="mailto:$2" style="color:#1a56db;">$2</a>',
    );
}

const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1');

function genderLabel(g?: string): string {
  if (g === 'men') return 'Men';
  if (g === 'women') return 'Women';
  return '';
}

/** "Mobile @ PCB - Women 1pm" */
export function fixtureLabel(m: ReportMatch, withTime: boolean): string {
  const parts = [`${m.awayTeamName} @ ${m.homeTeamName}`];
  const extra = [genderLabel(m.gender), m.matchType].filter(Boolean).join(', ');
  if (extra) parts.push(`- ${extra}`);
  if (m.title) parts.push(`(${m.title})`);
  if (withTime) parts.push(shortTime(m.kickoffAt));
  if (m.status === 'postponed') parts.push('POSTPONED');
  return parts.join(' ');
}

function refereeText(m: ReportMatch): string {
  if (m.referee.kind === 'unassigned') return 'Not yet assigned';
  if (m.referee.kind === 'awaiting') return 'Assigned, awaiting acceptance';
  const main = m.referee.officials
    .map((o) => (o.email ? `${o.name} - ${o.email}` : o.name))
    .join('; ');
  return m.assistants.length > 0
    ? `${main} (ARs: ${m.assistants.join(', ')})`
    : main;
}

function refereeHtml(m: ReportMatch): string {
  if (m.referee.kind === 'unassigned') {
    return '<span style="color:#b42318;font-weight:bold;">Not yet assigned</span>';
  }
  if (m.referee.kind === 'awaiting') {
    return '<span style="color:#6b7280;">Assigned, awaiting acceptance</span>';
  }
  const main = m.referee.officials
    .map((o) =>
      o.email
        ? `<strong>${esc(o.name)}</strong> - <a href="mailto:${esc(o.email)}" style="color:#1a56db;">${esc(o.email)}</a>`
        : `<strong>${esc(o.name)}</strong>`,
    )
    .join('<br/>');
  return m.assistants.length > 0
    ? `${main}<br/><span style="color:#374151;font-size:13px;">ARs: ${esc(m.assistants.join(', '))}</span>`
    : main;
}

function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    map.set(k, [...(map.get(k) ?? []), it]);
  }
  return [...map.entries()];
}

const TD = 'border:1px solid #000;padding:4px 8px;vertical-align:top;';
const TH = `${TD}text-align:left;font-size:16px;`;

export type WeeklyEmail = { subject: string; html: string; text: string };

export function renderWeeklyEmail(opts: {
  settings: WeeklyEmailSettings;
  weekendStart: Date;
  thisWeekend: ReportMatch[];
  later: ReportMatch[];
  appUrl?: string;
}): WeeklyEmail {
  const { settings: s, weekendStart, thisWeekend, later } = opts;
  const subject = `${s.subject} (${monthDay(weekendStart)})`;
  const html: string[] = [];
  const text: string[] = [];

  const paragraphs = (list: string[]) => {
    for (const p of list) {
      html.push(`<p style="margin:0 0 14px;">${richText(p)}</p>`);
      text.push(plain(p), '');
    }
  };

  paragraphs(s.intro);

  if (s.reminders.length > 0) {
    html.push(
      `<ol style="margin:0 0 14px;padding-left:28px;">${s.reminders
        .map((r) => `<li style="margin-bottom:4px;">${richText(r)}</li>`)
        .join('')}</ol>`,
    );
    s.reminders.forEach((r, i) => text.push(`${i + 1}. ${plain(r)}`));
    text.push('');
  }

  paragraphs(s.beforeGames);

  if (s.fees.length > 0 || s.feesHeading) {
    if (s.feesHeading) {
      html.push(`<p style="margin:0 0 6px;font-weight:bold;">${richText(s.feesHeading)}</p>`);
      text.push(plain(s.feesHeading));
    }
    html.push(
      `<p style="margin:0 0 14px;">${s.fees.map((f) => richText(f)).join('<br/>')}</p>`,
    );
    s.fees.forEach((f) => text.push(plain(f)));
    text.push('');
  }

  // This weekend's games.
  html.push(`<p style="margin:18px 0 6px;font-weight:bold;">This weekend's games</p>`);
  text.push("THIS WEEKEND'S GAMES");
  if (thisWeekend.length === 0) {
    html.push('<p style="margin:0 0 14px;">No matches scheduled this weekend.</p>');
    text.push('No matches scheduled this weekend.', '');
  } else {
    const rows: string[] = [];
    for (const [, ms] of groupBy(thisWeekend, (m) => centralDateKey(m.kickoffAt))) {
      ms.forEach((m, i) => {
        rows.push(
          `<tr><td style="${TD}font-weight:bold;white-space:nowrap;">${i === 0 ? esc(dayMonth(m.kickoffAt)) : ''}</td>` +
            `<td style="${TD}">${esc(fixtureLabel(m, true))}</td>` +
            `<td style="${TD}">${refereeHtml(m)}</td></tr>`,
        );
        text.push(
          `${i === 0 ? dayMonth(m.kickoffAt) : '      '}  ${fixtureLabel(m, true)}  |  ${refereeText(m)}`,
        );
      });
    }
    html.push(
      `<table style="border-collapse:collapse;width:100%;max-width:720px;margin:0 0 14px;font-size:14px;">` +
        `<tr><th style="${TH}">Date</th><th style="${TH}">Teams</th><th style="${TH}">Referee Assigned</th></tr>` +
        rows.join('') +
        `</table>`,
    );
    text.push('');
  }

  // Remaining schedule.
  if (s.weeksAhead > 0) {
    html.push(
      `<p style="margin:18px 0 6px;">Here is the remaining schedule. If your game is not here, please let us know.</p>`,
    );
    text.push('REMAINING SCHEDULE (if your game is not here, please let us know)');
    if (later.length === 0) {
      html.push('<p style="margin:0 0 14px;">No further matches scheduled yet.</p>');
      text.push('No further matches scheduled yet.', '');
    } else {
      const rows: string[] = [];
      for (const [, ms] of groupBy(later, (m) => weekendKey(m.kickoffAt))) {
        ms.forEach((m, i) => {
          rows.push(
            `<tr><td style="${TD}font-weight:bold;white-space:nowrap;">${i === 0 ? esc(dayMonth(m.kickoffAt)) : ''}</td>` +
              `<td style="${TD}">${esc(fixtureLabel(m, false))}</td></tr>`,
          );
          text.push(`${i === 0 ? dayMonth(m.kickoffAt) : '      '}  ${fixtureLabel(m, false)}`);
        });
      }
      html.push(
        `<table style="border-collapse:collapse;max-width:480px;margin:0 0 14px;font-size:14px;">${rows.join('')}</table>`,
      );
      text.push('');
    }
  }

  if (opts.appUrl) {
    html.push(
      `<p style="margin:0 0 14px;">Clubs and referees can see full match details in <a href="${esc(opts.appUrl)}" style="color:#1a56db;">matchReadyDS</a>.</p>`,
    );
    text.push(`Full match details: ${opts.appUrl}`, '');
  }

  if (s.signOff.length > 0) {
    html.push(`<p style="margin:18px 0 0;">${s.signOff.map((l) => richText(l)).join('<br/><br/>')}</p>`);
    text.push(...s.signOff.map(plain));
  }

  return {
    subject,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.4;color:#111;max-width:760px;">${html.join('\n')}</div>`,
    text: text.join('\n').trim(),
  };
}

// --------------------------------------------------------------- run it

type OutgoingMail = {
  to: string[];
  bcc: string[];
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
};

/**
 * The weekend that starts on a given Saturday (YYYY-MM-DD, Central time):
 * Saturday 00:00 to Monday 00:00. Undefined if it is not a valid Saturday.
 */
export function weekendFromSaturday(
  saturday: string,
): { start: Date; end: Date } | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(saturday.trim());
  if (!m) return undefined;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (
    day.getUTCFullYear() !== y ||
    day.getUTCMonth() !== mo - 1 ||
    day.getUTCDate() !== d ||
    day.getUTCDay() !== 6
  ) {
    return undefined;
  }
  const mon = new Date(Date.UTC(y, mo - 1, d + 2));
  return {
    start: centralMidnightUtc(y, mo, d),
    end: centralMidnightUtc(
      mon.getUTCFullYear(),
      mon.getUTCMonth() + 1,
      mon.getUTCDate(),
    ),
  };
}

/** Saturday (YYYY-MM-DD, Central) of the weekend `upcomingWeekend` picks. */
export function upcomingSaturday(now: Date): string {
  return centralDateKey(upcomingWeekend(now).start.toISOString());
}

/** Build the email for one weekend (no send). Shared by the Monday job and the scheduler screen. */
export async function buildWeeklyAssignmentsEmail(opts: {
  db: Firestore;
  orgId: string;
  settings: WeeklyEmailSettings;
  weekend: { start: Date; end: Date };
  appUrl?: string;
}): Promise<{ mail: OutgoingMail; thisWeekend: number; later: number }> {
  const { settings } = opts;
  const { start, end } = opts.weekend;
  const laterEnd = new Date(end.getTime() + settings.weeksAhead * 7 * 86_400_000);
  const [thisWeekend, later] = await Promise.all([
    loadReportMatches(opts.db, opts.orgId, start.toISOString(), end.toISOString()),
    settings.weeksAhead > 0
      ? loadReportMatches(opts.db, opts.orgId, end.toISOString(), laterEnd.toISOString())
      : Promise.resolve([]),
  ]);

  const email = renderWeeklyEmail({
    settings,
    weekendStart: start,
    thisWeekend,
    later,
    appUrl: opts.appUrl,
  });
  // With no visible recipient, send to the first Bcc address so the email is valid.
  const to = settings.to.length > 0 ? settings.to : settings.bcc.slice(0, 1);
  const bcc = settings.bcc.filter((b) => !to.includes(b));
  return {
    mail: { to, bcc, replyTo: settings.replyTo, ...email },
    thisWeekend: thisWeekend.length,
    later: later.length,
  };
}

export type WeeklyReportResult =
  | { sent: false; reason: string }
  | {
      sent: true;
      mailId: string;
      subject: string;
      recipients: number;
      thisWeekend: number;
      later: number;
    };

/** Monday job: obeys the sheet's `enabled` switch. */
export async function runWeeklyAssignmentsReport(opts: {
  db: Firestore;
  orgId: string;
  sheetId: string;
  serviceAccountJson: string;
  appUrl?: string;
  now?: Date;
  enqueue: (mail: OutgoingMail) => Promise<string>;
}): Promise<WeeklyReportResult> {
  const settings = await readWeeklyEmailSettings(
    opts.serviceAccountJson,
    opts.sheetId,
  );
  if (!settings.enabled) return { sent: false, reason: 'disabled in sheet' };
  if (settings.to.length === 0 && settings.bcc.length === 0) {
    return { sent: false, reason: 'no recipients in sheet' };
  }

  const built = await buildWeeklyAssignmentsEmail({
    db: opts.db,
    orgId: opts.orgId,
    settings,
    weekend: upcomingWeekend(opts.now ?? new Date()),
    appUrl: opts.appUrl,
  });
  const mailId = await opts.enqueue(built.mail);
  return {
    sent: true,
    mailId,
    subject: built.mail.subject,
    recipients: built.mail.to.length + built.mail.bcc.length,
    thisWeekend: built.thisWeekend,
    later: built.later,
  };
}

export type WeeklyEmailManualResult = {
  saturday: string;
  /** The sheet's `enabled` switch: whether the Monday 8 AM send is on. */
  mondayEnabled: boolean;
  to: string[];
  bcc: string[];
  replyTo?: string;
  subject: string;
  html: string;
  thisWeekend: number;
  later: number;
  sent: boolean;
  mailId?: string;
};

/**
 * Scheduler screen: preview or send the email for a chosen Saturday.
 * Works whether or not the Monday send is enabled in the sheet.
 */
export async function runWeeklyAssignmentsManual(opts: {
  db: Firestore;
  orgId: string;
  sheetId: string;
  serviceAccountJson: string;
  saturday: string;
  send: boolean;
  appUrl?: string;
  enqueue: (mail: OutgoingMail) => Promise<string>;
}): Promise<WeeklyEmailManualResult> {
  const weekend = weekendFromSaturday(opts.saturday);
  if (!weekend) throw new Error('Pick a Saturday (YYYY-MM-DD).');
  const settings = await readWeeklyEmailSettings(
    opts.serviceAccountJson,
    opts.sheetId,
  );
  const built = await buildWeeklyAssignmentsEmail({
    db: opts.db,
    orgId: opts.orgId,
    settings,
    weekend,
    appUrl: opts.appUrl,
  });
  const result: WeeklyEmailManualResult = {
    saturday: opts.saturday,
    mondayEnabled: settings.enabled,
    to: built.mail.to,
    bcc: built.mail.bcc,
    replyTo: built.mail.replyTo,
    subject: built.mail.subject,
    html: built.mail.html,
    thisWeekend: built.thisWeekend,
    later: built.later,
    sent: false,
  };
  if (!opts.send) return result;
  if (built.mail.to.length === 0) {
    throw new Error('No recipients: add a "to" or "bcc" row in the sheet’s Weekly email tab.');
  }
  result.mailId = await opts.enqueue(built.mail);
  result.sent = true;
  return result;
}
