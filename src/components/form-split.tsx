"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  classifyMaterialForm,
  formLabel,
  partitionByForm,
  type MaterialForm,
} from "@/lib/material-form";

type FormSplitProps<T> = {
  items: T[];
  getName: (item: T) => string;
  getMaterialType?: (item: T) => string | null | undefined;
  getKey?: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  emptyMessage?: string;
  listClassName?: string;
};

type Tab = "all" | MaterialForm;

export function FormSplitList<T>({
  items,
  getName,
  getMaterialType,
  getKey,
  renderItem,
  emptyMessage = "Nothing here yet.",
  listClassName = "summary-table",
}: FormSplitProps<T>) {
  const [tab, setTab] = useState<Tab>("all");
  const keyOf = getKey ?? getName;

  const withForm = useMemo(
    () =>
      items.map((item) => ({
        item,
        form: classifyMaterialForm({
          name: getName(item),
          materialType: getMaterialType?.(item),
        }),
      })),
    [items, getName, getMaterialType],
  );

  const { ore, refined } = useMemo(
    () => partitionByForm(withForm, (row) => row.form),
    [withForm],
  );

  const visible =
    tab === "ore" ? ore : tab === "refined" ? refined : withForm;

  if (items.length === 0) {
    return <p className="empty-state">{emptyMessage}</p>;
  }

  return (
    <div className="form-split">
      <div className="form-filter-row" role="tablist" aria-label="Ore or refined">
        {(
          [
            ["all", `All (${items.length})`],
            ["ore", `Ore (${ore.length})`],
            ["refined", `Refined (${refined.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "form-filter-btn active" : "form-filter-btn"}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "all" ? (
        <div className="form-split-sections">
          <FormSection
            form="ore"
            count={ore.length}
            listClassName={listClassName}
            items={ore}
            keyOf={keyOf}
            renderItem={renderItem}
          />
          <FormSection
            form="refined"
            count={refined.length}
            listClassName={listClassName}
            items={refined}
            keyOf={keyOf}
            renderItem={renderItem}
          />
        </div>
      ) : visible.length === 0 ? (
        <p className="empty-state">No {formLabel(tab).toLowerCase()} materials.</p>
      ) : (
        <ul className={listClassName}>
          {visible.map(({ item, form }) => (
            <li key={`${form}-${keyOf(item)}`}>{renderItem(item)}</li>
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
  items: { item: T; form: MaterialForm }[];
  listClassName: string;
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
}) {
  return (
    <section className="form-section" aria-label={formLabel(form)}>
      <h3 className="form-section-title">
        <span className={`form-badge form-badge-${form}`}>{formLabel(form)}</span>
        <span className="form-section-count">{count}</span>
      </h3>
      {items.length === 0 ? (
        <p className="empty-state compact">None logged.</p>
      ) : (
        <ul className={listClassName}>
          {items.map(({ item }) => (
            <li key={`${form}-${keyOf(item)}`}>{renderItem(item)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
