"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  applySuggestion,
  SUGGESTION_TYPE_LABEL,
  splitQuery,
  suggest,
  type Suggestion,
  type SuggestionSource,
} from "@/lib/search-suggestions";

/**
 * Dock search input with typed recommendations. Each recommendation starts
 * with a chip naming its type (ore, rarity, location, state ...). A space or
 * comma ends the word being typed, so the next word is matched on its own;
 * Enter (or Tab, or a click) takes the highlighted recommendation, adds that
 * separator and shows the next round of recommendations.
 */
export function DockSearchBox({
  query,
  onQueryChange,
  source,
  placeholder,
  title,
  label,
  context,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  source: SuggestionSource;
  placeholder: string;
  title: string;
  label: string;
  context: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [nav, setNav] = useState<{ query: string; index: number } | null>(null);
  const innerRef = useRef<HTMLInputElement | null>(null);

  const suggestions = useMemo(() => suggest(query, source), [query, source]);
  const typing = splitQuery(query).word.length > 0;
  const fallback = typing ? 0 : -1;
  const active = Math.min(nav && nav.query === query ? nav.index : fallback, suggestions.length - 1);
  const showing = open && suggestions.length > 0;

  function accept(suggestion: Suggestion) {
    onQueryChange(applySuggestion(query, suggestion));
    setNav(null);
    setOpen(true);
    innerRef.current?.focus();
  }

  function move(step: number) {
    if (!suggestions.length) return;
    const from = active < 0 ? (step > 0 ? -1 : 0) : active;
    setNav({ query, index: (from + step + suggestions.length) % suggestions.length });
    setOpen(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "ArrowRight" && typing && showing && active >= 0) {
      const input = event.currentTarget;
      if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return;
      event.preventDefault();
      accept(suggestions[active]);
    } else if (event.key === "Escape") {
      if (showing) {
        event.preventDefault();
        setOpen(false);
      }
    } else if ((event.key === "Enter" || event.key === "Tab") && showing && active >= 0) {
      if (event.key === "Tab" && !typing) return;
      event.preventDefault();
      accept(suggestions[active]);
    }
  }

  return (
    <div className="stock-search-wrap">
      <input
        ref={innerRef}
        type="search"
        role="combobox"
        className="stock-search"
        data-testid="stock-search"
        data-context={context}
        placeholder={placeholder}
        title={title}
        aria-label={label}
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setNav(null);
          setOpen(true);
          onQueryChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      {showing ? (
        <ul id={listId} role="listbox" className="suggest-menu" data-testid="stock-suggestions" aria-label="Recommendations">
          {suggestions.map((suggestion, index) => (
            <li
              key={`${suggestion.type}:${suggestion.text}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className="suggest-option"
              data-active={index === active || undefined}
              data-testid="stock-suggestion"
              onPointerDown={(event) => {
                event.preventDefault();
                accept(suggestion);
              }}
              onPointerEnter={() => setNav({ query, index })}
            >
              <span className="suggest-chip" data-type={suggestion.type}>
                {SUGGESTION_TYPE_LABEL[suggestion.type]}
              </span>
              <span className="suggest-text">{suggestion.text}</span>
              {suggestion.hint ? <span className="suggest-hint">{suggestion.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
