"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  classifyMaterialForm,
  formFilterLabel,
  formLabel,
  partitionByForm,
  FORM_ORDER,
  type MaterialForm,
} from "@/lib/material-form";
import {
  classifyMaterialRarity,
  rarityLabel,
  RARITY_ORDER,
  type MaterialRarity,
} from "@/lib/material-rarity";

type FormSplitProps<T> = {
  items: T[];
  getName: (item: T) => string;
  getMaterialType?: (item: T) => string | null | undefined;
  getKey?: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  emptyMessage?: string;
  listClassName?: string;
};

type FormTab = "all" | MaterialForm;
type RarityTab = "all" | MaterialRarity;

export function FormSplitList<T>({
  items,
  getName,
  getMaterialType,
  getKey,
  renderItem,
  emptyMessage = "Nothing here yet.",
  listClassName = "summary-table",
}: FormSplitProps<T>) {
  const [formTab, setFormTab] = useState<FormTab>("all");
  const [rarityTab, setRarityTab] = useState<RarityTab>("all");
  const keyOf = getKey ?? getName;

  const enriched = useMemo(
    () =>
      items.map((item) => {
        const name = getName(item);
        return {
          item,
          form: classifyMaterialForm({
            name,
            materialType: getMaterialType?.(item),
          }),
          rarity: classifyMaterialRarity(name),
        };
      }),
    [items, getName, getMaterialType],
  );

  const byForm = useMemo(
    () => partitionByForm(enriched, (row) => row.form),
    [enriched],
  );

  const formFiltered =
    formTab === "all"
      ? enriched
      : formTab === "raw"
        ? byForm.raw
        : formTab === "gem"
          ? byForm.gem
          : byForm.refined;

  const visible =
    rarityTab === "all"
      ? formFiltered
      : formFiltered.filter((row) => row.rarity === rarityTab);

  const rarityCounts = useMemo(() => {
    const counts = Object.fromEntries(
      RARITY_ORDER.map((r) => [r, 0]),
    ) as Record<MaterialRarity, number>;
    for (const row of formFiltered) {
      counts[row.rarity] += 1;
    }
    return counts;
  }, [formFiltered]);

  if (items.length === 0) {
    return <p className="empty-state">{emptyMessage}</p>;
  }

  return (
    <div className="form-split">
      <div
        className="form-filter-row"
        role="tablist"
        aria-label="Raw, refined, or gems"
      >
        {(
          [
            ["all", `All (${items.length})`],
            ["raw", `Raw (${byForm.raw.length})`],
            ["refined", `Refined (${byForm.refined.length})`],
            ["gem", `Gems (${byForm.gem.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={formTab === key}
            className={
              formTab === key ? "form-filter-btn active" : "form-filter-btn"
            }
            onClick={() => setFormTab(key)}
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
            rarityTab === "all"
              ? "form-filter-btn active"
              : "form-filter-btn"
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

      {formTab === "all" && rarityTab === "all" ? (
        <div className="form-split-sections">
          {FORM_ORDER.map((form) => {
            const sectionItems =
              form === "raw"
                ? byForm.raw
                : form === "gem"
                  ? byForm.gem
                  : byForm.refined;
            return (
              <FormSection
                key={form}
                form={form}
                count={sectionItems.length}
                listClassName={listClassName}
                items={sectionItems}
                keyOf={keyOf}
                renderItem={renderItem}
              />
            );
          })}
        </div>
      ) : visible.length === 0 ? (
        <p className="empty-state">
          No{" "}
          {formTab === "all"
            ? rarityLabel(rarityTab as MaterialRarity).toLowerCase()
            : formFilterLabel(formTab).toLowerCase()}{" "}
          materials
          {rarityTab !== "all" && formTab !== "all"
            ? ` · ${rarityLabel(rarityTab).toLowerCase()}`
            : ""}
          .
        </p>
      ) : (
        <ul className={listClassName}>
          {visible.map(({ item, form, rarity }) => (
            <li key={`${form}-${rarity}-${keyOf(item)}`}>
              {renderItem(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FormSection<T>({
  form,
  count,
  items,
  listClassName,
  keyOf,
  renderItem,
}: {
  form: MaterialForm;
  count: number;
  items: { item: T; form: MaterialForm; rarity: MaterialRarity }[];
  listClassName: string;
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
}) {
  return (
    <section className="form-section" aria-label={formFilterLabel(form)}>
      <h3 className="form-section-title">
        <span className={`form-badge form-badge-${form}`}>
          {formFilterLabel(form)}
        </span>
        <span className="form-section-count">{count}</span>
      </h3>
      {items.length === 0 ? (
        <p className="empty-state compact">None logged.</p>
      ) : (
        <ul className={listClassName}>
          {items.map(({ item, rarity }) => (
            <li key={`${form}-${rarity}-${keyOf(item)}`}>{renderItem(item)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Compact badges for a material name (form + rarity). */
export function MaterialBadges({
  name,
  materialType,
}: {
  name: string;
  materialType?: string | null;
}) {
  const form = classifyMaterialForm({ name, materialType });
  const rarity = classifyMaterialRarity(name);
  return (
    <>
      <span className={`form-badge form-badge-${form}`}>{formLabel(form)}</span>
      <span className={`rarity-badge rarity-badge-${rarity}`}>
        {rarityLabel(rarity)}
      </span>
    </>
  );
}
