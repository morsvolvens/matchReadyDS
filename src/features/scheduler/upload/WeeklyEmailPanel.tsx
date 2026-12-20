import { useState } from 'react';
import { Button, FormGroup, TextInput } from '@patternfly/react-core';
import { useApp } from '@/app/AppContext';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  callWeeklyAssignmentsEmail,
  isSaturdayDate,
  upcomingSaturdayIn,
  type WeeklyEmailResult,
} from '@/services/weeklyEmail';

function errorText(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message ?? '');
    if (msg) return msg;
  }
  return 'Something went wrong. Try again.';
}

/**
 * Scheduler: preview and send the weekly assignments email for a chosen
 * weekend. Recipients and wording come from the Sheet's "Weekly email" tab.
 */
export function WeeklyEmailPanel() {
  const { state, dataMode } = useApp();
  const timeZone = state.org.timezone || 'America/Chicago';
  const [saturday, setSaturday] = useState(() => upcomingSaturdayIn(timeZone));
  const [busy, setBusy] = useState<'preview' | 'send' | null>(null);
  const [preview, setPreview] = useState<WeeklyEmailResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const live = dataMode === 'live' && isFirebaseConfigured;
  const validDay = isSaturdayDate(saturday);
  const previewIsCurrent = preview != null && preview.saturday === saturday;

  const run = async (send: boolean) => {
    setError(null);
    setNote(null);
    if (send && previewIsCurrent) {
      const count = preview.to.length + preview.bcc.length;
      const ok = window.confirm(
        `Send “${preview.subject}” to ${count} recipient${count === 1 ? '' : 's'} now?`,
      );
      if (!ok) return;
    }
    setBusy(send ? 'send' : 'preview');
    try {
      const result = await callWeeklyAssignmentsEmail({ saturday, send });
      setPreview(result);
      if (result.sent) {
        setNote(
          `Sent “${result.subject}” to ${result.to.length + result.bcc.length} recipient(s).`,
        );
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rs-detail-card" aria-labelledby="upload-step-3">
      <h2 id="upload-step-3" className="rs-detail-section__label">
        3 · Weekly assignments email
      </h2>
      <p className="rs-match-card__meta">
        Email a weekend’s games and referees, plus the schedule after it, to
        the recipients in the Sheet’s <strong>Weekly email</strong> tab. Pick
        the Saturday, preview, then send.
      </p>
      {!live && (
        <p className="rs-match-card__meta" role="status">
          Available in the live app only (not demo mode).
        </p>
      )}
      <FormGroup label="Weekend starting Saturday" fieldId="weekly-email-saturday">
        <TextInput
          id="weekly-email-saturday"
          type="date"
          value={saturday}
          onChange={(_, v) => {
            setSaturday(v);
            setError(null);
            setNote(null);
          }}
        />
      </FormGroup>
      {saturday && !validDay && (
        <p className="rs-match-card__meta" role="alert">
          Pick a Saturday.
        </p>
      )}
      <div className="rs-actions rs-actions--inline">
        <Button
          variant="secondary"
          isDisabled={!live || !validDay || busy != null}
          isLoading={busy === 'preview'}
          onClick={() => void run(false)}
        >
          Preview
        </Button>
        <Button
          variant="primary"
          isDisabled={
            !live ||
            !validDay ||
            busy != null ||
            !previewIsCurrent ||
            preview.to.length === 0
          }
          isLoading={busy === 'send'}
          onClick={() => void run(true)}
        >
          Send
        </Button>
      </div>
      {error && (
        <p className="rs-match-card__meta" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className="rs-match-card__meta" role="status">
          {note}
        </p>
      )}
      {previewIsCurrent && (
        <div className="rs-stack pf-v6-u-mt-sm">
          <p className="rs-match-card__meta">
            <strong>To:</strong> {preview.to.join(', ') || 'No recipients'}
            {preview.bcc.length > 0 && (
              <>
                <br />
                <strong>Bcc:</strong> {preview.bcc.join(', ')}
              </>
            )}
            {preview.replyTo && (
              <>
                <br />
                <strong>Reply-to:</strong> {preview.replyTo}
              </>
            )}
            <br />
            <strong>Subject:</strong> {preview.subject}
            <br />
            {preview.thisWeekend} game(s) this weekend, {preview.later} later.
          </p>
          {preview.to.length === 0 && (
            <p className="rs-match-card__meta" role="alert">
              Add a “to” or “bcc” row in the Weekly email tab before sending.
            </p>
          )}
          <iframe
            title="Weekly email preview"
            srcDoc={preview.html}
            sandbox=""
            style={{
              width: '100%',
              minHeight: 480,
              border: '1px solid var(--pf-t--global--border--color--default, #ccc)',
              borderRadius: 8,
              background: '#fff',
            }}
          />
          <p className="rs-match-card__meta">
            Automatic Monday 8 AM send:{' '}
            <strong>{preview.mondayEnabled ? 'on' : 'off'}</strong>. Change it
            with the <code>enabled</code> row (TRUE / FALSE) in the Weekly email
            tab. Sending from here works either way.
          </p>
        </div>
      )}
    </section>
  );
}
