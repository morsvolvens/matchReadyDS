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
  competitionsEqual,
  levelAndGenderFromCompetition,
  OTHER_COMPETITION_VALUE,
} from '@/domain/competitions';
import { OTHER_OPPONENT_TEAM_ID } from '@/domain/fixtureRequests';
import { teamDisplayAbbreviation } from '@/domain/matchCardFooter';
import { dedupeTeamsForPicker } from '@/domain/teamList';
import { conferenceTeamOptions } from '@/domain/teams';
import { isFirebaseConfigured } from '@/services/firebase';
import { callCreateMatch, defaultOrgId } from '@/services/orgData';
import { OpponentSearchPicker } from '@/ui/OpponentSearchPicker';
import '@/features/teamAdmin/team-admin.css';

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

/** Assigner creates a match (Sheet + Firestore) without a fixture-request queue. */
export function AddMatchPage() {
  const { currentUser, state, store, dataMode, refresh, hasAssignerRole } =
    useApp();
  const navigate = useNavigate();
  const scheduleHref = useAppHref('/scheduler/schedule');
  const matchHref = useAppHref('/matches');
  const addMatchBack = useMemo(
    () => ({ to: scheduleHref, label: 'Schedule' }),
    [scheduleHref],
  );
  useContextualAppBack(addMatchBack);

  const teams = state.teams;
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

  const defaultKick = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    d.setHours(15, 0, 0, 0);
    return d;
  }, []);

  const [homeTeamId, setHomeTeamId] = useState('');
  const [awayTeamId, setAwayTeamId] = useState('');
  const [homeOtherName, setHomeOtherName] = useState('');
  const [awayOtherName, setAwayOtherName] = useState('');
  const [date, setDate] = useState(() => toLocalDateValue(defaultKick));
  const [time, setTime] = useState(() => toLocalTimeValue(defaultKick));
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [competition, setCompetition] = useState('');
  const [otherCompetition, setOtherCompetition] = useState('');
  const isOtherCompetition = competition === OTHER_COMPETITION_VALUE;
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    home?: boolean;
    away?: boolean;
  }>({});
  const [busy, setBusy] = useState(false);

  const homeOther = homeTeamId === OTHER_OPPONENT_TEAM_ID;
  const awayOther = awayTeamId === OTHER_OPPONENT_TEAM_ID;

  const rosterOptions = useMemo(
    () => conferenceTeamOptions(dedupeTeamsForPicker(teams)),
    [teams],
  );

  const filteredRoster = useMemo(() => {
    // "Other…" competition: show every club.
    const selected = isOtherCompetition ? '' : competition.trim();
    if (!selected) return rosterOptions;
    return rosterOptions.filter((option) =>
      competitionsEqual(option.conference, selected),
    );
  }, [rosterOptions, competition, isOtherCompetition]);

  const homeOptions = useMemo(
    () =>
      filteredRoster.filter(
        (option) => option.id !== awayTeamId || awayOther,
      ),
    [filteredRoster, awayTeamId, awayOther],
  );
  const awayOptions = useMemo(
    () =>
      filteredRoster.filter(
        (option) => option.id !== homeTeamId || homeOther,
      ),
    [filteredRoster, homeTeamId, homeOther],
  );

  if (!currentUser || !hasAssignerRole) {
    return (
      <div className="rs-stack">
        <p className="rs-match-card__meta">Scheduler access required.</p>
      </div>
    );
  }

  const resolveTeamName = (
    teamId: string,
    otherName: string,
  ): string | null => {
    if (teamId === OTHER_OPPONENT_TEAM_ID) {
      const name = otherName.trim();
      return name || null;
    }
    const team = teams.find((t) => t.id === teamId);
    if (!team) return null;
    return teamDisplayAbbreviation(team, team.name);
  };

  const onSubmit = async () => {
    setError(null);
    setFieldErrors({});
    const kickoffAt = combineKickoff(date, time);
    if (!kickoffAt) {
      setError('Enter a valid date and kickoff time.');
      return;
    }
    if (!homeTeamId || !awayTeamId) {
      setError('Select home and away teams.');
      setFieldErrors({
        home: !homeTeamId,
        away: !awayTeamId,
      });
      return;
    }
    if (homeTeamId === awayTeamId && homeTeamId !== OTHER_OPPONENT_TEAM_ID) {
      setError('Home and away must be different teams.');
      setFieldErrors({ home: true, away: true });
      return;
    }
    const homeTeamName = resolveTeamName(homeTeamId, homeOtherName);
    const awayTeamName = resolveTeamName(awayTeamId, awayOtherName);
    if (!homeTeamName) {
      setError(homeOther ? 'Enter the home team name.' : 'Select a home team.');
      setFieldErrors({ home: true });
      return;
    }
    if (!awayTeamName) {
      setError(awayOther ? 'Enter the away team name.' : 'Select an away team.');
      setFieldErrors({ away: true });
      return;
    }
    if (
      homeOther &&
      awayOther &&
      homeTeamName.toLowerCase() === awayTeamName.toLowerCase()
    ) {
      setError('Home and away team names must be different.');
      setFieldErrors({ home: true, away: true });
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
    // No competition picked: use the home club's competition.
    const homeTeam = teams.find((t) => t.id === homeTeamId);
    const chosenCompetition =
      (isOtherCompetition ? otherCompetition : competition).trim() ||
      homeTeam?.competition?.trim() ||
      '';
    // Level and gender come from the competition (no separate fields).
    const { level, gender } = levelAndGenderFromCompetition(
      chosenCompetition,
      homeTeam?.gender,
    );

    const facts = {
      homeTeamId,
      awayTeamId,
      homeTeamName,
      awayTeamName,
      kickoffAt,
      venueName: venueName.trim(),
      venueAddress: venueAddress.trim(),
      competition: chosenCompetition || undefined,
      level,
      gender,
      notes: notes.trim() || undefined,
      flightProvided: false,
      housingProvided: false,
    };

    setBusy(true);
    try {
      let matchId: string | null = null;
      if (dataMode === 'live' && isFirebaseConfigured) {
        const created = await callCreateMatch({
          orgId: defaultOrgId(),
          ...facts,
        });
        matchId = store.createMatch(facts, {
          matchId: created.matchId,
          sheetRowKey: created.sheetRowKey,
        });
        refresh();
      } else {
        matchId = store.createMatch(facts);
      }
      if (!matchId) {
        setError('Could not create match — check teams and required fields.');
        return;
      }
      navigate(`${matchHref}/${matchId}`);
    } catch (err) {
      console.error('Create match failed', err);
      const message =
        err instanceof Error ? err.message : 'Failed to create match.';
      setError(message);
      if (
        /distinct home and away|team names must be different|select home and away/i.test(
          message,
        )
      ) {
        setFieldErrors({ home: true, away: true });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rs-stack rs-fixture-form">
      <Title headingLevel="h1" size="lg">
        Add a match
      </Title>
      <p className="rs-match-card__meta">
        Creates the match on the Google Sheet and releases it for team
        confirmation. Neither side is pre-confirmed.
      </p>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Home team" isRequired fieldId="am-home">
          <OpponentSearchPicker
            inputId="am-home"
            options={homeOptions}
            selectedId={homeOther ? '' : homeTeamId}
            selectedOtherName={homeOther ? homeOtherName : ''}
            invalid={Boolean(fieldErrors.home)}
            onPickClub={(id) => {
              setHomeTeamId(id);
              setHomeOtherName('');
              setFieldErrors((current) => ({ ...current, home: false }));
            }}
            onPickOther={(name) => {
              setHomeTeamId(OTHER_OPPONENT_TEAM_ID);
              setHomeOtherName(name);
              setFieldErrors((current) => ({ ...current, home: false }));
            }}
            onClear={() => {
              setHomeTeamId('');
              setHomeOtherName('');
            }}
            ariaLabel="Search home club"
            placeholder="Type the home club name"
          />
        </FormGroup>

        <FormGroup label="Away team" isRequired fieldId="am-away">
          <OpponentSearchPicker
            inputId="am-away"
            options={awayOptions}
            selectedId={awayOther ? '' : awayTeamId}
            selectedOtherName={awayOther ? awayOtherName : ''}
            invalid={Boolean(fieldErrors.away)}
            onPickClub={(id) => {
              setAwayTeamId(id);
              setAwayOtherName('');
              setFieldErrors((current) => ({ ...current, away: false }));
            }}
            onPickOther={(name) => {
              setAwayTeamId(OTHER_OPPONENT_TEAM_ID);
              setAwayOtherName(name);
              setFieldErrors((current) => ({ ...current, away: false }));
            }}
            onClear={() => {
              setAwayTeamId('');
              setAwayOtherName('');
            }}
            ariaLabel="Search away club"
            placeholder="Type the away club name"
          />
        </FormGroup>
      </div>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Date" isRequired fieldId="am-date">
          <TextInput
            id="am-date"
            type="date"
            value={date}
            onChange={(_e, v) => setDate(v)}
          />
        </FormGroup>

        <FormGroup label="Kickoff time" isRequired fieldId="am-time">
          <TextInput
            id="am-time"
            type="time"
            value={time}
            onChange={(_e, v) => setTime(v)}
          />
        </FormGroup>
      </div>

      <div className="rs-form-row rs-form-row--2">
        <FormGroup label="Venue name" isRequired fieldId="am-venue">
          <TextInput
            id="am-venue"
            value={venueName}
            onChange={(_e, v) => setVenueName(v)}
            placeholder="Field or complex name"
          />
        </FormGroup>

        <FormGroup label="Venue address" fieldId="am-address">
          <TextInput
            id="am-address"
            value={venueAddress}
            onChange={(_e, v) => setVenueAddress(v)}
            placeholder="Street, city, state, ZIP"
          />
        </FormGroup>
      </div>

      <div>
        <FormGroup label="Competition" fieldId="am-competition">
          <FormSelect
            id="am-competition"
            value={competition}
            onChange={(_e, v) => {
              setCompetition(v);
              // Drop club picks that are outside the newly selected competition.
              if (v.trim() && v !== OTHER_COMPETITION_VALUE) {
                const allowed = new Set(
                  rosterOptions
                    .filter((option) =>
                      competitionsEqual(option.conference, v),
                    )
                    .map((option) => option.id),
                );
                if (
                  homeTeamId &&
                  homeTeamId !== OTHER_OPPONENT_TEAM_ID &&
                  !allowed.has(homeTeamId)
                ) {
                  setHomeTeamId('');
                  setHomeOtherName('');
                }
                if (
                  awayTeamId &&
                  awayTeamId !== OTHER_OPPONENT_TEAM_ID &&
                  !allowed.has(awayTeamId)
                ) {
                  setAwayTeamId('');
                  setAwayOtherName('');
                }
              }
            }}
            aria-label="Competition"
          >
            <FormSelectOption value="" label="Home club's competition" />
            {competitions.map((c) => (
              <FormSelectOption key={c} value={c} label={c} />
            ))}
            <FormSelectOption value={OTHER_COMPETITION_VALUE} label="Other…" />
          </FormSelect>
          {isOtherCompetition && (
            <TextInput
              id="am-competition-other"
              className="pf-v6-u-mt-sm"
              value={otherCompetition}
              onChange={(_e, v) => setOtherCompetition(v)}
              aria-label="Competition name"
              placeholder="Competition name (e.g. a tournament or friendly)"
            />
          )}
        </FormGroup>
      </div>

      <FormGroup label="Notes" fieldId="am-notes">
        <TextArea
          id="am-notes"
          value={notes}
          onChange={(_e, v) => setNotes(v)}
          rows={3}
          aria-label="Notes"
        />
      </FormGroup>

      {error && (
        <p className="rs-fixture-form__error" role="alert">
          {error}
        </p>
      )}

      <Button
        variant="primary"
        isDisabled={busy}
        isLoading={busy}
        onClick={() => void onSubmit()}
      >
        Add match
      </Button>
    </div>
  );
}
