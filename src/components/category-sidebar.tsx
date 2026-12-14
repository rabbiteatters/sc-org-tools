"use client";

import type { CategoryKey, CategoryNode } from "@/lib/item-category";

function isWithin(selected: CategoryKey, key: string): boolean {
  return selected === key || (selected?.startsWith(`${key}/`) ?? false);
}

/** In-game style category tree: All items, groups with counts, sub-categories under the open group. */
export function CategorySidebar({
  tree,
  total,
  selected,
  onSelect,
  label,
}: {
  tree: CategoryNode[];
  total: number;
  selected: CategoryKey;
  onSelect: (key: CategoryKey) => void;
  label: string;
}) {
  return (
    <nav className="category-sidebar" aria-label={label} data-testid="category-sidebar">
      <button
        type="button"
        className="category-item category-all"
        aria-current={selected === null ? "true" : undefined}
        onClick={() => onSelect(null)}
      >
        <span>All items</span>
        <span className="category-count">{total}</span>
      </button>
      <ul className="category-tree">
        {tree.map((node) => {
          const open = isWithin(selected, node.key) && node.children.length > 0;
          return (
            <li key={node.key}>
              <button
                type="button"
                className="category-item category-group"
                aria-current={selected === node.key ? "true" : undefined}
                data-within={isWithin(selected, node.key) || undefined}
                aria-expanded={node.children.length > 0 ? open : undefined}
                onClick={() => onSelect(selected === node.key ? null : node.key)}
              >
                <span>
                  {node.children.length > 0 ? (
                    <span className="category-caret" aria-hidden="true">
                      {open ? "▾" : "▸"}
                    </span>
                  ) : null}
                  {node.label}
                </span>
                <span className="category-count">{node.count}</span>
              </button>
              {open ? (
                <ul className="category-sub">
                  {node.children.map((child) => (
                    <li key={child.key}>
                      <button
                        type="button"
                        className="category-item category-child"
                        aria-current={selected === child.key ? "true" : undefined}
                        onClick={() => onSelect(selected === child.key ? node.key : child.key)}
                      >
                        <span>{child.label}</span>
                        <span className="category-count">{child.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
