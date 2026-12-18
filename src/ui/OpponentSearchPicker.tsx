import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { TextInput } from '@patternfly/react-core';
import { searchClubOptions } from '@/domain/clubSearch';
import type { ConferenceTeamOption } from '@/ui/ConferenceTeamPicker';
import './ClubSearchPicker.css';

type Row =
  | { kind: 'club'; option: ConferenceTeamOption }
  | { kind: 'other'; name: string };

/**
 * Single-club search picker. Shows a removable chip once chosen.
 * The last result lets the user use the typed name for a club that isn't
 * listed (`onPickOther`).
 */
export function OpponentSearchPicker({
  options,
  selectedId,
  selectedOtherName,
  onPickClub,
  onPickOther,
  onClear,
  ariaLabel = 'Search opponent',
  placeholder = 'Type the opponent club name',
  inputId = 'fr-opponent',
  invalid = false,
}: {
  options: ConferenceTeamOption[];
  /** Picked club id ('' when none or when an unlisted name is used). */
  selectedId: string;
  /** Typed name for an unlisted opponent ('' when none). */
  selectedOtherName: string;
  onPickClub: (id: string) => void;
  onPickOther: (name: string) => void;
  onClear: () => void;
  ariaLabel?: string;
  placeholder?: string;
  inputId?: string;
  /** Show the search box in its error state. */
  invalid?: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const rows = useMemo<Row[]>(() => {
    const typed = query.trim();
    if (!typed) return [];
    const clubs: Row[] = searchClubOptions(options, typed).map((option) => ({
      kind: 'club',
      option,
    }));
    return [...clubs, { kind: 'other', name: typed }];
  }, [options, query]);

  const choose = (row: Row) => {
    if (row.kind === 'club') onPickClub(row.option.id);
    else onPickOther(row.name);
    setQuery('');
    setActive(0);
  };

  const picked = options.find((o) => o.id === selectedId);
  const chipLabel = picked
    ? picked.name
    : selectedOtherName.trim()
      ? `${selectedOtherName.trim()} (not listed)`
      : '';

  if (chipLabel) {
    return (
      <div className="rs-filter-chips" role="group" aria-label="Chosen opponent">
        <button
          type="button"
          className="rs-filter-chip rs-filter-chip--selected"
          onClick={onClear}
          title="Change opponent"
          aria-label={`Opponent ${chipLabel}. Remove to choose another`}
        >
          {chipLabel} ×
        </button>
      </div>
    );
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && rows.length > 0) {
      e.preventDefault();
      setActive((i) => (i + 1) % rows.length);
    } else if (e.key === 'ArrowUp' && rows.length > 0) {
      e.preventDefault();
      setActive((i) => (i - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter' && rows.length > 0) {
      e.preventDefault();
      choose(rows[Math.min(active, rows.length - 1)]);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const open = rows.length > 0;

  return (
    <div className="rs-club-search">
      <TextInput
        id={inputId}
        validated={invalid ? 'error' : 'default'}
        type="search"
        value={query}
        onChange={(_, v) => {
          setQuery(v);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        aria-label={ariaLabel}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
      />
      {open && (
        <ul id={listId} role="listbox" className="rs-club-search__list">
          {rows.map((row, i) => (
            <li
              key={row.kind === 'club' ? row.option.id : '__other__'}
              role="option"
              aria-selected={i === active}
              className={
                i === active
                  ? 'rs-club-search__option rs-club-search__option--active'
                  : 'rs-club-search__option'
              }
              onMouseDown={(e) => {
                e.preventDefault();
                choose(row);
              }}
              onMouseEnter={() => setActive(i)}
            >
              {row.kind === 'club' ? (
                <>
                  <span className="rs-club-search__name">{row.option.name}</span>
                  <span className="rs-club-search__conf">{row.option.conference}</span>
                </>
              ) : (
                <span className="rs-club-search__conf" style={{ textAlign: 'left' }}>
                  Not listed — use “{row.name}”
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
