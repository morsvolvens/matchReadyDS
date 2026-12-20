import { httpsCallable } from 'firebase/functions';
import { functions, isFirebaseConfigured } from '@/services/firebase';
import { defaultOrgId } from '@/services/orgData';

/** What the weeklyAssignmentsEmailCallable function returns. */
export type WeeklyEmailResult = {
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

/** Preview (send=false) or send the weekly assignments email for a Saturday. */
export async function callWeeklyAssignmentsEmail(input: {
  saturday: string;
  send: boolean;
}): Promise<WeeklyEmailResult> {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Cloud Functions are not configured.');
  }
  const fn = httpsCallable(functions, 'weeklyAssignmentsEmailCallable');
  const result = await fn({ orgId: defaultOrgId(), ...input });
  return result.data as WeeklyEmailResult;
}

/**
 * Saturday (YYYY-MM-DD) of the coming weekend in `timeZone`; on a Saturday or
 * Sunday, the current weekend. Same rule as the Monday email.
 */
export function upcomingSaturdayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const offset = weekday === 0 ? -1 : 6 - weekday;
  const d = new Date(
    Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')) + offset),
  );
  return d.toISOString().slice(0, 10);
}

/** True when YYYY-MM-DD is a real Saturday. */
export function isSaturdayDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value && d.getUTCDay() === 6;
}
