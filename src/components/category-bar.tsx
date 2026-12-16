"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  toggleGroup,
  toggleSub,
  type CategoryNode,
  type CategorySelection,
} from "@/lib/item-category";

const ICONS: Record<string, ReactNode> = {
  all: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  Armor: <path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6l-8-3Z" />,
  Weapons: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    </>
  ),
  "Ship components": (
    <>
      <path d="M12 2c3 3 4.5 7 4.5 11L12 17l-4.5-4C7.5 9 9 5 12 2Z" />
      <path d="m7.5 13-3 4 4-.5M16.5 13l3 4-4-.5M10 20h4" />
    </>
  ),
  Materials: (
    <>
      <path d="m6 3-3 6 9 12 9-12-3-6H6Z" />
      <path d="M3 9h18M9 3l3 18 3-18" />
    </>
  ),
  "Creature & flora": (
    <>
      <path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" />
      <path d="M5 19c3-5 6-8 10-10" />
    </>
  ),
  "Currency & medals": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.5 9.5c-.6-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-1.9-.5-2.5-1.5M12 6v2m0 8v2" />
    </>
  ),
  Consumables: (
    <>
      <path d="M6 3h12l-1.5 17a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1L6 3Z" />
      <path d="M6.5 9h11" />
    </>
  ),
  "Salvage & data": (
    <>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </>
  ),
  Other: (
    <>
      <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </>
  ),
};

function CategoryIcon({ name }: { name: string }) {
  return (
    <svg
      className="category-icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name] ?? ICONS.Other}
    </svg>
  );
}

function selectedSubCount(selected: CategorySelection, node: CategoryNode): number {
  if (selected.includes(node.key)) return node.children.length;
  return node.children.filter((child) => selected.includes(child.key)).length;
}

/**
 * In-game style category bar: one icon chip per group.
 * Click selects/clears the whole group; groups with subs show a refine menu on hover
 * (caret click on touch).
 */
export function CategoryBar({
  tree,
  total,
  selected,
  onChange,
  label,
}: {
  tree: CategoryNode[];
  total: number;
  selected: CategorySelection;
  onChange: (next: string[]) => void;
  label: string;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openKey) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!barRef.current?.contains(event.target as Node)) setOpenKey(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKey(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openKey]);

  return (
    <div className="category-bar" ref={barRef} role="group" aria-label={label} data-testid="category-bar">
      <button
        type="button"
        className="category-chip"
        data-testid="category-all"
        aria-pressed={selected.length === 0}
        onClick={() => {
          setOpenKey(null);
          onChange([]);
        }}
      >
        <CategoryIcon name="all" />
        <span>All items</span>
        <span className="category-count">{total}</span>
      </button>

      {tree.map((node) => {
        const hasSubs = node.children.length > 0;
        const picked = selectedSubCount(selected, node);
        const active = selected.includes(node.key) || picked > 0;

        if (!hasSubs) {
          return (
            <button
              key={node.key}
              type="button"
              className="category-chip"
              data-testid={`category-${node.key}`}
              aria-pressed={active}
              onClick={() => onChange(toggleGroup(selected, node))}
            >
              <CategoryIcon name={node.key} />
              <span>{node.label}</span>
              <span className="category-count">{node.count}</span>
            </button>
          );
        }

        const open = openKey === node.key;
        const menuId = `category-menu-${node.key.replace(/\W+/g, "-")}`;
        return (
          <div
            className="category-dd"
            key={node.key}
            data-open={open || undefined}
            onMouseEnter={() => setOpenKey(node.key)}
            onMouseLeave={() => setOpenKey((current) => (current === node.key ? null : current))}
          >
            <button
              type="button"
              className="category-chip"
              data-testid={`category-${node.key}`}
              aria-pressed={active}
              aria-haspopup="true"
              aria-expanded={open}
              aria-controls={open ? menuId : undefined}
              title={`${node.label}: click to select all, hover for sub-categories`}
              onClick={() => onChange(toggleGroup(selected, node))}
            >
              <CategoryIcon name={node.key} />
              <span>{node.label}</span>
              {picked > 0 ? (
                <span className="category-picked" data-testid={`category-picked-${node.key}`}>
                  {picked === node.children.length ? "All" : picked}
                </span>
              ) : (
                <span className="category-count">{node.count}</span>
              )}
              <span
                className="category-caret"
                aria-hidden="true"
                data-testid={`category-caret-${node.key}`}
                onClick={(event) => {
                  // Touch / fine control: caret toggles the refine menu.
                  event.preventDefault();
                  event.stopPropagation();
                  setOpenKey(open ? null : node.key);
                }}
              >
                ▾
              </span>
            </button>
            {open ? (
              <div
                className="category-menu"
                id={menuId}
                role="group"
                aria-label={`${node.label} sub-categories`}
              >
                <label className="category-option category-option-all">
                  <input
                    type="checkbox"
                    checked={selected.includes(node.key)}
                    onChange={() => onChange(toggleGroup(selected, node))}
                  />
                  <span>All {node.label.toLowerCase()}</span>
                  <span className="category-count">{node.count}</span>
                </label>
                {node.children.map((child) => (
                  <label className="category-option" key={child.key}>
                    <input
                      type="checkbox"
                      checked={selected.includes(node.key) || selected.includes(child.key)}
                      onChange={() => onChange(toggleSub(selected, node, child.key))}
                    />
                    <span>{child.label}</span>
                    <span className="category-count">{child.count}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
