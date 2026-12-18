import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { TextInput } from '@patternfly/react-core';
import type { ConferenceTeamOption } from '@/ui/ConferenceTeamPicker';
import { searchClubOptions } from '@/domain/clubSearch';
import './ClubSearchPicker.css';

/**
 * Type-to-search club picker (scheduler assigning Team Admin clubs).
 * Selected clubs are shown by the caller (e.g. as removable chips).
 */
export function ClubSearchPicker({
  options,
  selectedIds,
  onChange,
  ariaLabel = 'Search clubs',
  placeholder = 'Type a club or conference name',
}: {
  options: ConferenceTeamOption[];
  selectedIds: string[];
  onChange: (next: string[]) => void;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(
    () => searchClubOptions(options, query, new Set(selectedIds)),
    [options, query, selectedIds],
  );

  const add = (id: string) => {
    if (!selectedIds.includes(id)) onChange([...selectedIds, id]);
    setQuery('');
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length > 0) {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length > 0) {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && results.length > 0) {
      e.preventDefault();
      add(results[Math.min(active, results.length - 1)].id);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const open = query.trim().length > 0;

  return (
    <div className="rs-club-search">
      <TextInput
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
          {results.length === 0 ? (
            <li className="rs-club-search__empty">No matching clubs</li>
          ) : (
            results.map((o, i) => (
              <li
                key={o.id}
                role="option"
                aria-selected={i === active}
                className={
                  i === active
                    ? 'rs-club-search__option rs-club-search__option--active'
                    : 'rs-club-search__option'
                }
                // mousedown keeps focus in the input while picking
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(o.id);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="rs-club-search__name">{o.name}</span>
                <span className="rs-club-search__conf">{o.conference}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
