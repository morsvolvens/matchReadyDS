import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { TextInput } from '@patternfly/react-core';
import { memberListName } from '@/domain/members';
import { searchMembers } from '@/domain/memberSearch';
import type { UserProfile } from '@/domain/types';
import './ClubSearchPicker.css';

/** Type-to-search member picker; calls onPick with the chosen member. */
export function MemberSearchPicker({
  users,
  excludeUids,
  onPick,
  disabled = false,
  ariaLabel = 'Search members',
  placeholder = 'Type a name or email',
}: {
  users: UserProfile[];
  excludeUids: ReadonlySet<string>;
  onPick: (user: UserProfile) => void;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(
    () => searchMembers(users, query, excludeUids),
    [users, query, excludeUids],
  );

  const pick = (u: UserProfile) => {
    onPick(u);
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
      pick(results[Math.min(active, results.length - 1)]);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const open = query.trim().length > 0 && !disabled;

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
        isDisabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
      />
      {open && (
        <ul id={listId} role="listbox" className="rs-club-search__list">
          {results.length === 0 ? (
            <li className="rs-club-search__empty">No matching members</li>
          ) : (
            results.map((u, i) => (
              <li
                key={u.uid}
                role="option"
                aria-selected={i === active}
                className={
                  i === active
                    ? 'rs-club-search__option rs-club-search__option--active'
                    : 'rs-club-search__option'
                }
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(u);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="rs-club-search__name">{memberListName(u)}</span>
                <span className="rs-club-search__conf">{u.email}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
