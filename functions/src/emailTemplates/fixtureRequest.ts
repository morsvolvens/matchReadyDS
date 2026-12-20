/**
 * A Team Admin asked for a new fixture: tell schedulers so they can approve
 * or decline it in Scheduler → Schedule → Requests → Fixtures.
 */
import { appName, formatKickoffDateTime, type EmailBody } from './shared';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function fixtureRequestEmailBody(opts: {
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string;
  venueName: string;
  venueAddress?: string;
  competition?: string;
  notes?: string;
  requesterName: string;
  reviewUrl: string;
}): EmailBody {
  const when = formatKickoffDateTime(opts.kickoffAt);
  const fixture = `${opts.homeTeamName} v ${opts.awayTeamName}`;
  const subject = `Match request: ${fixture} (${when})`;
  const lines: [string, string][] = [
    ['Home', opts.homeTeamName],
    ['Away', opts.awayTeamName],
    ['When', when],
    ['Venue', opts.venueName],
  ];
  if (opts.venueAddress?.trim()) lines.push(['Address', opts.venueAddress.trim()]);
  if (opts.competition?.trim()) lines.push(['Competition', opts.competition.trim()]);
  if (opts.notes?.trim()) lines.push(['Notes', opts.notes.trim()]);

  const text = [
    `${opts.requesterName} requested a match in ${appName()}.`,
    '',
    ...lines.map(([k, v]) => `${k}: ${v}`),
    '',
    `Approve or decline: ${opts.reviewUrl}`,
    '',
    `If you are not signed in, log in first — you'll be taken to Fixture requests afterward.`,
  ].join('\n');

  const html = `<p><strong>${esc(opts.requesterName)}</strong> requested a match in ${esc(appName())}.</p>
<p>${lines.map(([k, v]) => `<strong>${k}:</strong> ${esc(v)}`).join('<br/>')}</p>
<p><a href="${esc(opts.reviewUrl)}" style="display:inline-block;background-color:#000;color:#fff;padding:12px 24px;text-decoration:none;border-radius:4px;">Approve or decline</a></p>
<p style="color:#666;font-size:13px;">Opens Scheduler → Schedule → Requests → Fixtures. If you are not signed in, you'll be asked to log in first.</p>`;

  return { subject, text, html };
}
