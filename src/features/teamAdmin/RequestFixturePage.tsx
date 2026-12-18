import { useMemo, useState } from 'react';
import {
  Button,
  FormGroup,
  FormSelect,
  FormSelectOption,
  TextArea,
  TextInput,
  Title,
} from '@patternfly/react-core';
import { useNavigate } from 'react-router-dom';
import { useApp, useAppHref } from '@/app/AppContext';
import { useContextualAppBack } from '@/app/shell/contextualBar';
import { DEPLOY_ORG_ID } from '@/config/brand';
import {
  competitionOptionsFromSchedule,
  levelAndGenderFromCompetition,
  competitionsEqual,
  OTHER_COMPETITION_VALUE,
} from '@/domain/competitions';
import { OTHER_OPPONENT_TEAM_ID } from '@/domain/fixtureRequests';
import { OpponentSearchPicker } from '@/ui/OpponentSearchPicker';
import { dedupeTeamsForPicker } from '@/domain/teamList';
import {
  conferenceTeamOptions,
} from '@/domain/teams';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  createFixtureRequestInFirestore,
  defaultOrgId,
} from '@/services/orgData';

function toLocalDateValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalTimeValue(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function combineKickoff(date: string, time: string): string | null {
  if (!date.trim() || !time.trim()) return null;
  const iso = new Date(`${date}T${time}:00`);
  if (Number.isNaN(iso.getTime())) return null;
  return iso.toISOString();
}

export function RequestFixturePage() {
  const { currentUser, state, store, dataMode, refresh } = useApp();
  const navigate = useNavigate();
  const teamAdminHref = useAppHref('/team-admin');
  const fixtureBack = useMemo(
    () => ({ to: teamAdminHref, label: 'Team Admin' }),
    [teamAdminHref],
  );
  useContextualAppBack(fixtureBack);
  const competitions = useMemo(
    () =>
      competitionOptionsFromSchedule({
        orgCompetitions: state.org.competitions,
        teamCompetitions: state.teams.map((t) => t.competition),
        matchCompetitions: state.matches.map((m) => m.competition),
        deployOrgId: DEPLOY_ORG_ID,
      }),
    [state.org.competitions, state.teams, state.matches],
  );

  const myTeams = useMemo(() => {
    if (!currentUser) return [];
    return currentUser.teamIds
      .map((id) => state.teams.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => t != null);
  }, [currentUser, state.teams]);

  const myTeamOptions = useMemo(
    () => conferenceTeamOptions(dedupeTeamsForPicker(myTeams)),
    [myTeams],
  );

  const defaultKick = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    d.setHours(15, 0, 0, 0);
    return d;
  }, []);

  const [requesterTeamId, setRequesterTeamId] = useState(
    () => myTeams[0]?.id ?? '',
  );
  const [side, setSide] = useState<'home' | 'away'>('home');
  const [opponentTeamId, setOpponentTeamId] = useState('');
  const [opponentTeamName, setOpponentTeamName] = useState('');
  const [date, setDate] = useState(() => toLocalDateValue(defaultKick));
  const [time, setTime] = useState(() => toLocalTimeValue(defaultKick));
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  // Default to the Team Admin's own club competition when it's listed.
  const [competition, setCompetition] = useState(() => {
    const own = myTeams[0]?.competition?.trim() ?? '';
    return competitions.find((c) => competitionsEqual(c, own)) ?? '';
  });
  const [otherCompetition, setOtherCompetition] = useState('');
  const isOtherCompetition = competition === OTHER_COMPETITION_VALUE;
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const otherOpponent = opponentTeamId === OTHER_OPPONENT_TEAM_ID;

  const rosterOptions = useMemo(
    () => conferenceTeamOptions(dedupeTeamsForPicker(state.teams)),
    [state.teams],
  );

  const opponents = useMemo(() => {
    // "Other…" competition: show every club as a possible opponent.
    const selected =
      competition === OTHER_COMPETITION_VALUE ? '' : competition.trim();
    const base = selected
      ? rosterOptions.filter((option) =>
          competitionsEqual(option.conference, selected),
        )
      : rosterOptions;
    return base.filter((option) => option.id !== requesterTeamId);
  }, [rosterOptions, competition, requesterTeamId]);

  if (!currentUser || !currentUser.roles.includes('teamAdmin')) {
    return (
      <div className="rs-stack">
        <p className="rs-match-card__meta">Team Admin access required.</p>
      </div>
    );
  }

  if (myTeams.length === 0) {
    return (
      <div className="rs-stack">
        <Title headingLevel="h1" size="lg">
          Request a fixture
        </Title>
        <p className="rs-match-card__meta">
          Your account is not linked to a club yet. Ask an assigner to add your
          email on the Contacts sheet, then try again.
        </p>
      </div>
    );
  }

  const onSubmit = async () => {
    setError(null);
    const kickoffAt = combineKickoff(date, time);
    if (!kickoffAt) {
      setError('Enter a valid date and kickoff time.');
      return;
    }
    if (!requesterTeamId || !opponentTeamId) {
      setError('Select your team and an opponent.');
      return;
    }
    if (otherOpponent && !opponentTeamName.trim()) {
      setError('Enter the opponent name.');
      return;
    }
    if (!venueName.trim()) {
      setError('Venue name is required.');
      return;
    }
    if (isOtherCompetition && !otherCompetition.trim()) {
      setError('Enter the competition name, or pick one from the list.');
      return;
    }
    const chosenCompetition = (
      isOtherCompetition ? otherCompetition : competition
    ).trim();
    // Level and gender come from the competition (no separate fields).
    const { level, gender } = levelAndGenderFromCompetition(
      chosenCompetition,
      state.teams.find((t) => t.id === requesterTeamId)?.gender,
    );

    setBusy(true);
    try {
      const reqId = store.submitFixtureRequest({
        requesterUserId: currentUser.uid,
        requesterTeamId,
        side,
        opponentTeamId,
        opponentTeamName: otherOpponent ? opponentTeamName.trim() : undefined,
        kickoffAt,
        venueName: venueName.trim(),
        venueAddress: venueAddress.trim(),
        competition: chosenCompetition || undefined,
        level,
        gender,
        notes: notes.trim() || undefined,
        flightProvided: false,
        housingProvided: false,
      });
      if (!reqId) {
        setError('Could not submit — check teams and required fields.');
        return;
      }

      if (dataMode === 'live' && isFirebaseConfigured) {
        const created = store
          .getState()
          .fixtureRequests.find((r) => r.id === reqId);
        if (created) {
          await createFixtureRequestInFirestore(defaultOrgId(), {
            ...created,
            orgId: defaultOrgId(),
          });
        }
      }
      refresh();
      navigate(teamAdminHref);
    } catch (err) {
      console.error('Fixture request failed', err);
      setError(
        err instanceof Error ? err.message : 'Failed to submit fixture request.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rs-stack rs-fixture-form">
      <Title headingLevel="h1" size="lg">
        Request a fixture
      </Title>
      <p className="rs-match-card__meta">
        Submit schedule facts for assigner review. If approved, the match is
        added to the Sheet and released for team confirmation.
      </p>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Your team" isRequired fieldId="fr-my-team">
          <FormSelect
            id="fr-my-team"
            value={requesterTeamId}
            onChange={(_e, v) => {
              setRequesterTeamId(v);
              if (opponentTeamId === v) {
                setOpponentTeamId('');
                setOpponentTeamName('');
              }
            }}
            aria-label="Your team"
          >
            {(() => {
              const list =
                myTeamOptions.length > 0
                  ? myTeamOptions
                  : myTeams.map((t) => ({
                      id: t.id,
                      name: t.name,
                      conference: t.competition?.trim() || '',
                    }));
              // Club name only; add the competition just when two of your
              // clubs share a name (e.g. Baton Rouge D3 and D4).
              return list.map((option) => {
                const clash =
                  list.filter((o) => o.name === option.name).length > 1;
                return (
                  <FormSelectOption
                    key={option.id}
                    value={option.id}
                    label={
                      clash && option.conference
                        ? `${option.name} (${option.conference})`
                        : option.name
                    }
                  />
                );
              });
            })()}
          </FormSelect>
        </FormGroup>

        <FormGroup label="Your side" isRequired fieldId="fr-side">
          <FormSelect
            id="fr-side"
            value={side}
            onChange={(_e, v) => setSide(v === 'away' ? 'away' : 'home')}
            aria-label="Home or Away"
          >
            <FormSelectOption value="home" label="Home" />
            <FormSelectOption value="away" label="Away" />
          </FormSelect>
        </FormGroup>
      </div>

      <div className="rs-fixture-form__opponent">
        <FormGroup label="Opponent" isRequired fieldId="fr-opponent">
          <OpponentSearchPicker
            options={opponents}
            selectedId={otherOpponent ? '' : opponentTeamId}
            selectedOtherName={otherOpponent ? opponentTeamName : ''}
            onPickClub={(id) => {
              setOpponentTeamId(id);
              setOpponentTeamName('');
            }}
            onPickOther={(name) => {
              setOpponentTeamId(OTHER_OPPONENT_TEAM_ID);
              setOpponentTeamName(name);
            }}
            onClear={() => {
              setOpponentTeamId('');
              setOpponentTeamName('');
            }}
            ariaLabel="Search opponent club"
          />
        </FormGroup>
      </div>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Date" isRequired fieldId="fr-date">
          <TextInput
            id="fr-date"
            type="date"
            value={date}
            onChange={(_e, v) => setDate(v)}
          />
        </FormGroup>

        <FormGroup label="Kickoff time" isRequired fieldId="fr-time">
          <TextInput
            id="fr-time"
            type="time"
            value={time}
            onChange={(_e, v) => setTime(v)}
          />
        </FormGroup>
      </div>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Venue name" isRequired fieldId="fr-venue">
          <TextInput
            id="fr-venue"
            value={venueName}
            onChange={(_e, v) => setVenueName(v)}
            placeholder="Field or complex name"
          />
        </FormGroup>

        <FormGroup label="Venue address" fieldId="fr-address">
          <TextInput
            id="fr-address"
            value={venueAddress}
            onChange={(_e, v) => setVenueAddress(v)}
            placeholder="Street, city, state, ZIP"
          />
        </FormGroup>
      </div>

      <div>
        <FormGroup label="Competition" fieldId="fr-competition">
          <FormSelect
            id="fr-competition"
            value={competition}
            onChange={(_e, v) => {
              setCompetition(v);
              if (
                v.trim() &&
                v !== OTHER_COMPETITION_VALUE &&
                opponentTeamId &&
                opponentTeamId !== OTHER_OPPONENT_TEAM_ID
              ) {
                const stillValid = rosterOptions.some(
                  (option) =>
                    option.id === opponentTeamId &&
                    competitionsEqual(option.conference, v),
                );
                if (!stillValid) {
                  setOpponentTeamId('');
                  setOpponentTeamName('');
                }
              }
            }}
            aria-label="Competition"
          >
            <FormSelectOption value="" label="All conferences" />
            {competitions.map((c) => (
              <FormSelectOption key={c} value={c} label={c} />
            ))}
            <FormSelectOption value={OTHER_COMPETITION_VALUE} label="Other…" />
          </FormSelect>
          {isOtherCompetition && (
            <TextInput
              id="fr-competition-other"
              className="pf-v6-u-mt-sm"
              value={otherCompetition}
              onChange={(_e, v) => setOtherCompetition(v)}
              aria-label="Competition name"
              placeholder="Competition name (e.g. a tournament or friendly)"
            />
          )}
        </FormGroup>
      </div>

      <FormGroup label="Notes" fieldId="fr-notes">
        <TextArea
          id="fr-notes"
          value={notes}
          onChange={(_e, v) => setNotes(v)}
          rows={3}
          aria-label="Notes"
        />
      </FormGroup>

      {error && (
        <p className="rs-match-card__meta" role="alert">
          {error}
        </p>
      )}

      <Button
        variant="primary"
        isDisabled={busy}
        isLoading={busy}
        onClick={() => void onSubmit()}
      >
        Submit request
      </Button>
    </div>
  );
}
