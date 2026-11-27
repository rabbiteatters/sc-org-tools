"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { Blueprint } from "@/lib/blueprint-types";

type RecipeSelectorProps = {
  recipes: Blueprint[];
  value: string;
  onChange: (id: string) => void;
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function RecipeSelector({
  recipes,
  value,
  onChange,
}: RecipeSelectorProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = recipes.find((recipe) => recipe.id === value) ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const filtered = useMemo(() => {
    const q = normalize(query);
    const list = !q
      ? recipes
      : recipes.filter((recipe) => {
          const hay =
            `${recipe.kind} ${recipe.name} ${recipe.description ?? ""}`.toLowerCase();
          return hay.includes(q);
        });
    return list.slice(0, 100);
  }, [recipes, query]);

  function choose(recipe: Blueprint) {
    onChange(recipe.id);
    setOpen(false);
    setQuery("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((index) =>
        filtered.length === 0 ? 0 : Math.min(index + 1, filtered.length - 1),
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const chosen = filtered[highlight];
      if (chosen) choose(chosen);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div className="material-selector" ref={rootRef}>
      <div className="material-selector-control">
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={
            selected
              ? `${selected.kind === "wikelo" ? "Wikelo" : "Blueprint"} — ${selected.name}`
              : "Search blueprints & Wikelo missions…"
          }
          value={open ? query : selected?.name ?? ""}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {open ? (
        <div className="material-selector-menu" id={listboxId} role="listbox">
          {filtered.length === 0 ? (
            <p className="material-selector-empty">No matching recipes.</p>
          ) : (
            filtered.map((recipe, index) => {
              const active = index === highlight;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  role="option"
                  aria-selected={active || recipe.id === value}
                  className={
                    active
                      ? "material-selector-option active"
                      : "material-selector-option"
                  }
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(recipe)}
                >
                  <span className="material-selector-option-name">
                    {recipe.kind === "wikelo" ? "Wikelo" : "Blueprint"} —{" "}
                    {recipe.name}
                  </span>
                  <span className="material-selector-option-meta">
                    {recipe.materials.length} materials
                    {recipe.description
                      ? ` · ${recipe.description.slice(0, 72)}`
                      : ""}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
