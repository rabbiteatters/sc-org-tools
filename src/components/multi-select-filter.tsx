"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export type MultiSelectOption = { value: string; label: string };

function rankOption(label: string, text: string): number {
  const lower = label.toLowerCase();
  if (lower.startsWith(text)) return 0;
  if (lower.split(/[\s()-]+/).some((part) => part && part.startsWith(text))) return 1;
  return lower.includes(text) ? 2 : -1;
}

function OptionLabel({ label, text }: { label: string; text: string }) {
  if (text && label.toLowerCase().startsWith(text)) {
    return (
      <span>
        <b>{label.slice(0, text.length)}</b>
        {label.slice(text.length)}
      </span>
    );
  }
  return <span>{label}</span>;
}

/**
 * Dropdown of checkboxes. An empty selection means "no filter" (everything shows) and
 * is drawn with every option ticked; ticking an option from there keeps only that one.
 * With `searchable` the trigger is a text input: typing narrows the list (matches that
 * start with the text come first), Arrow keys move through it and Enter ticks the
 * highlighted match.
 */
export function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
  testId,
  allLabel = "All",
  searchable = false,
}: {
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  testId: string;
  allLabel?: string;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [nav, setNav] = useState<{ text: string; index: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();

  function close() {
    setOpen(false);
    setText("");
    setNav(null);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setText("");
        setNav(null);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setText("");
        setNav(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const needle = text.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!needle) return options;
    return options
      .map((option) => ({ option, rank: rankOption(option.label, needle) }))
      .filter((item) => item.rank >= 0)
      .sort((a, b) => a.rank - b.rank)
      .map((item) => item.option);
  }, [options, needle]);
  const active = Math.min(nav && nav.text === text ? nav.index : needle ? 0 : -1, visible.length - 1);

  const labels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  const summary =
    labels.length === 0 ? allLabel : labels.length === 1 ? labels[0] : `${labels.length} selected`;

  function toggle(value: string) {
    if (selected.length === 0) {
      onChange([value]);
      return;
    }
    const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];
    onChange(next.length === options.length ? [] : next);
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!visible.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = active < 0 ? (step > 0 ? -1 : 0) : active;
      setNav({ text, index: (from + step + visible.length) % visible.length });
    } else if (event.key === "Enter") {
      if (open && active >= 0 && visible[active]) {
        event.preventDefault();
        toggle(visible[active].value);
        setText("");
        setNav(null);
      }
    } else if (event.key === "Tab" && open && needle && visible[active]) {
      toggle(visible[active].value);
      close();
    }
  }

  const menu = open ? (
    <div className="category-menu" id={menuId} role={searchable ? "listbox" : "group"} aria-label={label} aria-multiselectable={searchable || undefined}>
      {!needle ? (
        <label className="category-option category-option-all">
          <input type="checkbox" checked={selected.length === 0} onChange={() => onChange([])} />
          <span>{allLabel}</span>
        </label>
      ) : null}
      {visible.map((option, index) => (
        <label
          className="category-option"
          key={option.value}
          data-active={index === active || undefined}
          onPointerEnter={searchable && needle ? () => setNav({ text, index }) : undefined}
        >
          <input
            type="checkbox"
            checked={selected.length === 0 || selected.includes(option.value)}
            onChange={() => {
              toggle(option.value);
              if (needle) {
                setText("");
                setNav(null);
                inputRef.current?.focus();
              }
            }}
          />
          <OptionLabel label={option.label} text={needle} />
        </label>
      ))}
      {needle && visible.length === 0 ? <p className="category-empty">No match for “{text.trim()}”</p> : null}
    </div>
  ) : null;

  if (searchable) {
    return (
      <div className="category-dd multi-dd" ref={rootRef} data-open={open || undefined}>
        <div className="category-chip category-combo" data-selected={selected.length > 0 || undefined}>
          <span className="multi-dd-label">{label}</span>
          <input
            ref={inputRef}
            type="text"
            className="category-combo-input"
            data-testid={testId}
            data-summary={summary}
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            aria-autocomplete="list"
            aria-label={`${label}: ${summary}`}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={summary}
            value={text}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setText(event.target.value);
              setNav(null);
              setOpen(true);
            }}
            onKeyDown={onInputKeyDown}
          />
          <button
            type="button"
            tabIndex={-1}
            className="category-caret category-combo-caret"
            aria-label={open ? `Close ${label}` : `Open ${label}`}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              if (open) close();
              else {
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
          >
            ▾
          </button>
        </div>
        {menu}
      </div>
    );
  }

  return (
    <div className="category-dd multi-dd" ref={rootRef} data-open={open || undefined}>
      <button
        type="button"
        className="category-chip"
        data-testid={testId}
        aria-pressed={selected.length > 0}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="multi-dd-label">{label}</span>
        <span className="multi-dd-value" data-testid={`${testId}-value`}>
          {summary}
        </span>
        <span className="category-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {menu}
    </div>
  );
}
