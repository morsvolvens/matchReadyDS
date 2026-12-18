import { useMemo, useState } from 'react';
import { Button } from '@patternfly/react-core';
import { useApp } from '@/app/AppContext';
import { divisionFilterOptionsFromMatches } from '@/domain/divisionFilters';
import {
  CREW_DEFAULTS_ALL_KEY,
  crewDefaultsKeyForCompetition,
  resolveCrewDefaults,
  matchEligibleForCrewDefaultsReapply,
  type DefaultCrewByLevel,
} from '@/domain/crewDefaults';
import { GlobalDivisionFilters } from '@/features/global/GlobalDivisionFilters';
import { FeeDefaultsPanel } from '@/features/scheduler/queues/FeeDefaultsPanel';
import { REQUESTABLE_SLOT_SHORT, type RequestableSlot } from '@/domain/types';
import { isFirebaseConfigured } from '@/services/firebase';
import {
  applyCrewDefaultsToStockMatchesInFirestore,
  defaultOrgId,
  saveOrgCrewSettings,
} from '@/services/orgData';

const ROLE_OPTIONS: RequestableSlot[] = ['mo', 'ar1', 'ar2', 'no4', 'cmo'];

function toggleRole(
  roles: RequestableSlot[],
  slot: RequestableSlot,
): RequestableSlot[] {
  if (slot === 'mo') return ['mo'];
  const set = new Set(roles);
  if (set.has(slot)) set.delete(slot);
  else set.add(slot);
  set.add('mo');
  return ROLE_OPTIONS.filter((r) => set.has(r));
}

export function CrewDefaultsPanel() {
  const { state, store, refresh } = useApp();
  const [competitionFilter, setCompetitionFilter] = useState<string | null>(
    null,
  );
  const [local, setLocal] = useState<DefaultCrewByLevel>(
    () => ({ ...(state.org.defaultCrewByLevel ?? {}) }),
  );
  const [busy, setBusy] = useState<'save' | 'apply' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const filterOptions = useMemo(
    () => divisionFilterOptionsFromMatches(state.matches),
    [state.matches],
  );

  /** Competition only: roles are set per competition (no level or gender chips). */
  const displayOptions = useMemo(
    () => ({ ...filterOptions, genders: [], levels: [] }),
    [filterOptions],
  );

  /** "All competitions" edits the default for any competition not set on its own. */
  const currentKey = competitionFilter
    ? crewDefaultsKeyForCompetition(competitionFilter)
    : CREW_DEFAULTS_ALL_KEY;
  const currentLabel = competitionFilter ?? 'all competitions';

  const currentRoles = useMemo(
    () => resolveCrewDefaults('', competitionFilter, local).roles,
    [competitionFilter, local],
  );

  const stockMatchCount = useMemo(
    () => state.matches.filter((m) => matchEligibleForCrewDefaultsReapply(m)).length,
    [state.matches],
  );

  const dirty =
    JSON.stringify(local) !==
    JSON.stringify(state.org.defaultCrewByLevel ?? {});

  const setRolesForCurrent = (roles: RequestableSlot[]) => {
    setLocal((prev) => ({
      ...prev,
      [currentKey]: { roles },
    }));
  };

  const save = async () => {
    setNote(null);
    setBusy('save');
    try {
      store.setOrgCrewDefaults(local);
      if (isFirebaseConfigured) {
        await saveOrgCrewSettings(defaultOrgId(), {
          defaultCrewByLevel: local,
        });
      }
      setNote('Crew defaults saved.');
      refresh();
    } catch (err) {
      setNote(
        err instanceof Error ? err.message : 'Failed to save crew defaults.',
      );
    } finally {
      setBusy(null);
    }
  };

  const applyToStock = async () => {
    setNote(null);
    setBusy('apply');
    try {
      const defaults = dirty ? local : state.org.defaultCrewByLevel;
      if (dirty) {
        store.setOrgCrewDefaults(local);
        if (isFirebaseConfigured) {
          await saveOrgCrewSettings(defaultOrgId(), {
            defaultCrewByLevel: local,
          });
        }
      }
      let n = 0;
      if (isFirebaseConfigured) {
        n = await applyCrewDefaultsToStockMatchesInFirestore(
          defaultOrgId(),
          state.matches,
          defaults,
        );
      } else {
        n = store.applyCrewDefaultsToStockMatches(defaults);
      }
      setNote(
        n > 0
          ? `Applied defaults to ${n} match(es) with no MO or AR assigned.`
          : 'No matches without MO/AR to update.',
      );
      refresh();
    } catch (err) {
      setNote(
        err instanceof Error ? err.message : 'Failed to apply crew defaults.',
      );
    } finally {
      setBusy(null);
    }
  };

  if (state.matches.length === 0) {
    return (
      <p className="rs-match-card__meta">
        Sync your Schedule sheet first — crew defaults are set per competition
        found in synced matches.
      </p>
    );
  }

  return (
    <div className="rs-stack">
      <p className="rs-match-card__meta">
        Pick a competition, then choose the officials its games need. All
        competitions sets the default for any competition without its own
        setting. Save stores settings for future syncs and releases. Apply
        updates matches with no MO or AR assigned yet. Default match fees below
        apply payout amounts across a date range.
      </p>

      <GlobalDivisionFilters
        options={displayOptions}
        genderFilter={null}
        levelFilter={null}
        competitionFilter={competitionFilter}
        onGenderChange={() => {}}
        onLevelChange={() => {}}
        onCompetitionChange={setCompetitionFilter}
        stageSecondary={false}
        ariaLabel="Pick a competition from synced schedule"
      />

      {(
        <section
          className="rs-detail-card"
          aria-label={`Default roles for ${currentLabel}`}
        >
          <div
            className="rs-filter-chips"
            role="group"
            aria-label={`Roles for ${currentLabel}`}
          >
            {ROLE_OPTIONS.map((slot) => {
              const selected = currentRoles.includes(slot);
              const disabled = slot === 'mo';
              return (
                <button
                  key={slot}
                  type="button"
                  className={`rs-filter-chip${
                    selected ? ' rs-filter-chip--selected' : ''
                  }`}
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() =>
                    setRolesForCurrent(toggleRole(currentRoles, slot))
                  }
                >
                  {REQUESTABLE_SLOT_SHORT[slot]}
                </button>
              );
            })}
          </div>
          <p className="rs-match-card__meta pf-v6-u-mt-sm">
            MO is always required. Roles for {currentLabel}.
          </p>
          <div className="rs-actions rs-actions--inline">
            <Button
              variant="primary"
              isDisabled={!dirty || busy != null}
              isLoading={busy === 'save'}
              onClick={() => void save()}
            >
              Save crew defaults
            </Button>
            <Button
              variant="secondary"
              isDisabled={busy != null || stockMatchCount === 0}
              isLoading={busy === 'apply'}
              onClick={() => void applyToStock()}
            >
              Apply to unassigned MO/AR
              {stockMatchCount > 0 ? ` (${stockMatchCount})` : ''}
            </Button>
          </div>
          {note && (
            <p className="rs-match-card__meta" role="status">
              {note}
            </p>
          )}
        </section>
      )}

      <FeeDefaultsPanel
        competitionFilter={competitionFilter}
        genderFilter={null}
      />
    </div>
  );
}
