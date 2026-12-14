"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  classifyMaterialForm,
  formFilterLabel,
  formLabel,
  groupByMaterial,
  type MaterialForm,
  type MaterialGroup,
} from "@/lib/material-form";
import {
  classifyMaterialRarity,
  rarityLabel,
  RARITY_ORDER,
  type MaterialRarity,
} from "@/lib/material-rarity";

export type StateFilter = "all" | MaterialForm;

type MaterialStateListProps<T> = {
  items: T[];
  getName: (item: T) => string;
  getMaterialType?: (item: T) => string | null | undefined;
  /** One row per material; `state` is the active state filter. */
  renderGroup: (group: MaterialGroup<T>, state: StateFilter) => ReactNode;
  emptyMessage?: string;
  listClassName?: string;
};

type RarityTab = "all" | MaterialRarity;

/**
 * One row per material (base name), with the unrefined and refined stock of
 * that material together. Filter by state and rarity.
 */
export function MaterialStateList<T>({
  items,
  getName,
  getMaterialType,
  renderGroup,
  emptyMessage = "Nothing here yet.",
  listClassName = "summary-table",
}: MaterialStateListProps<T>) {
  const [stateTab, setStateTab] = useState<StateFilter>("all");
  const [rarityTab, setRarityTab] = useState<RarityTab>("all");

  const groups = useMemo(
    () =>
      groupByMaterial(
        items,
        getName,
        (item) =>
          classifyMaterialForm({
            name: getName(item),
            materialType: getMaterialType?.(item),
          }),
      ).map((group) => ({
        group,
        rarity: classifyMaterialRarity(group.name),
      })),
    [items, getName, getMaterialType],
  );

  const stateCounts = useMemo(() => {
    const counts = { raw: 0, refined: 0 };
    for (const { group } of groups) {
      if (group.raw) counts.raw += 1;
      if (group.refined) counts.refined += 1;
    }
    return counts;
  }, [groups]);

  const inState = groups.filter(
    ({ group }) => stateTab === "all" || group[stateTab] != null,
  );
  const visible =
    rarityTab === "all"
      ? inState
      : inState.filter((row) => row.rarity === rarityTab);

  const rarityCounts = useMemo(() => {
    const counts = Object.fromEntries(
      RARITY_ORDER.map((r) => [r, 0]),
    ) as Record<MaterialRarity, number>;
    for (const row of inState) counts[row.rarity] += 1;
    return counts;
  }, [inState]);

  if (items.length === 0) {
    return <p className="empty-state">{emptyMessage}</p>;
  }

  return (
    <div className="form-split">
      <div
        className="form-filter-row"
        role="tablist"
        aria-label="Unrefined or refined"
      >
        {(
          [
            ["all", `All (${groups.length})`],
            ["raw", `${formFilterLabel("raw")} (${stateCounts.raw})`],
            ["refined", `${formFilterLabel("refined")} (${stateCounts.refined})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={stateTab === key}
            className={
              stateTab === key ? "form-filter-btn active" : "form-filter-btn"
            }
            onClick={() => setStateTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="form-filter-row rarity-filter-row"
        role="tablist"
        aria-label="Rarity"
      >
        <button
          type="button"
          role="tab"
          aria-selected={rarityTab === "all"}
          className={
            rarityTab === "all" ? "form-filter-btn active" : "form-filter-btn"
          }
          onClick={() => setRarityTab("all")}
        >
          All rarities
        </button>
        {RARITY_ORDER.filter((r) => r !== "unknown" || rarityCounts.unknown > 0).map(
          (rarity) => (
            <button
              key={rarity}
              type="button"
              role="tab"
              aria-selected={rarityTab === rarity}
              className={
                rarityTab === rarity
                  ? `form-filter-btn rarity-btn rarity-btn-${rarity} active`
                  : `form-filter-btn rarity-btn rarity-btn-${rarity}`
              }
              onClick={() => setRarityTab(rarity)}
            >
              {rarityLabel(rarity)} ({rarityCounts[rarity]})
            </button>
          ),
        )}
      </div>

      {visible.length === 0 ? (
        <p className="empty-state">
          No{" "}
          {stateTab === "all"
            ? rarityTab === "all"
              ? ""
              : `${rarityLabel(rarityTab).toLowerCase()} `
            : `${formFilterLabel(stateTab).toLowerCase()} `}
          materials
          {rarityTab !== "all" && stateTab !== "all"
            ? ` · ${rarityLabel(rarityTab).toLowerCase()}`
            : ""}
          .
        </p>
      ) : (
        <ul className={listClassName}>
          {visible.map(({ group }) => (
            <li key={group.key}>{renderGroup(group, stateTab)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Material name, a gem marker when relevant, the state(s) and rarity. */
export function MaterialBadges({
  name,
  materialType,
  states,
}: {
  name: string;
  materialType?: string | null;
  /** Show these states instead of classifying `name`. */
  states?: MaterialForm[];
}) {
  const forms = states ?? [classifyMaterialForm({ name, materialType })];
  const rarity = classifyMaterialRarity(name);
  return (
    <>
      {forms.map((form) => (
        <span key={form} className={`form-badge form-badge-${form}`}>
          {formLabel(form)}
        </span>
      ))}
      <span className={`rarity-badge rarity-badge-${rarity}`}>
        {rarityLabel(rarity)}
      </span>
    </>
  );
}
