"use client";

import { useEffect, useMemo, useState } from "react";

import "./mining-runs.css";
import { CategoryBar } from "@/components/category-bar";
import { DataSourceInfo } from "@/components/data-source-info";
import { AddStockForm } from "@/components/holdings";
import { MiningForm } from "@/components/mining-form";
import type { Crewmate } from "@/lib/faction-types";
import {
  buildCategoryTree,
  matchesCategory,
  NO_CATEGORIES,
  type CategorySelection,
} from "@/lib/item-category";
import { baseMaterialName, isGemName } from "@/lib/material-form";
import { classifyMaterialRarity } from "@/lib/material-rarity";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import type { OreQualityPayload } from "@/lib/ore-quality-types";
import { itemKey, type StorageItem } from "@/lib/storage-items";
import type { StockCategory } from "@/lib/stock-types";

type Selected =
  | { mode: "minable"; name: string }
  | { mode: "stock"; name: string; category: StockCategory };

type AddItemDialogProps = {
  open: boolean;
  onClose: () => void;
  items: StorageItem[];
  crewmates: Crewmate[];
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
  viewOrgSid?: string | null;
  /** When set, open directly on the Mining picked-up form for this material. */
  initialMinable?: string | null;
};

const KIND_LABEL: Record<StockCategory, string> = {
  material: "Material",
  loot: "Loot",
  crafted: "Crafted",
};

export function AddItemDialog({
  open,
  onClose,
  items,
  crewmates,
  minables,
  oreQuality,
  locations,
  viewOrgSid = null,
  initialMinable = null,
}: AddItemDialogProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategorySelection>(NO_CATEGORIES);
  const [selected, setSelected] = useState<Selected | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCategory(NO_CATEGORIES);
    setSelected(
      initialMinable?.trim()
        ? { mode: "minable", name: baseMaterialName(initialMinable) }
        : null,
    );
  }, [open, initialMinable]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (selected) setSelected(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, onClose]);

  const minableBases = useMemo(() => {
    const set = new Set<string>();
    for (const material of minables.materials) {
      set.add(baseMaterialName(material.name).toLowerCase());
    }
    return set;
  }, [minables.materials]);

  const isMinableItem = (item: StorageItem) =>
    item.kind === "material" && minableBases.has(itemKey(item.name, "material"));

  const filtered = useMemo(() => {
    const search = parseSearch(query);
    return items
      .filter((item) => matchesCategory(item.name, item.kind, category))
      .filter((item) =>
        matchesMaterialSearch(
          item.kind === "material"
            ? {
                name: item.name,
                rarity: classifyMaterialRarity(item.name),
                quality: null,
                isGem: isGemName(item.name),
              }
            : { name: item.name, rarity: "unknown", quality: null, isGem: false },
          search,
        ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items, category, query]);

  const tree = useMemo(() => buildCategoryTree(items, category), [items, category]);

  const trimmedQuery = query.trim();
  const exactMatch = trimmedQuery
    ? items.some((item) => item.name.toLowerCase() === trimmedQuery.toLowerCase())
    : true;
  const showCustom = trimmedQuery.length > 0 && !exactMatch;

  if (!open) return null;

  return (
    <div
      className="entry-dialog-backdrop"
      data-testid="add-item-dialog"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="entry-dialog entry-edit-dialog add-item-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-item-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="entry-dialog-head">
          <h3 id="add-item-dialog-title" data-testid="add-item-dialog-title">
            {selected ? `Add ${selected.name}` : "Add item"}
          </h3>
          <div className="picked-up-actions">
            {selected ? (
              <button
                type="button"
                className="btn-ghost"
                data-testid="add-item-back"
                onClick={() => setSelected(null)}
              >
                Back
              </button>
            ) : null}
            <button
              type="button"
              className="btn-ghost"
              aria-label="Close"
              data-testid="add-item-close"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        {selected?.mode === "minable" ? (
          <div data-testid="add-item-minable" className="add-item-stage">
            <div className="picked-up-head">
              <p className="help-text" style={{ margin: 0 }}>
                Minable material — same entry layout as Mining. Quality is fixed at 0 or 500 for
                picked-up stock.
              </p>
              <DataSourceInfo minables={minables} oreQuality={oreQuality} />
            </div>
            <MiningForm
              key={`minable-${selected.name}`}
              source="picked_up"
              initialMaterial={selected.name}
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
              selectedOrgSid={viewOrgSid}
              onDone={onClose}
            />
          </div>
        ) : selected?.mode === "stock" ? (
          <div data-testid="add-item-stock" className="add-item-stage">
            <AddStockForm
              category={selected.category}
              itemName={selected.name}
              crewmates={crewmates}
              selectedOrgSid={viewOrgSid}
              onAdded={onClose}
            />
          </div>
        ) : (
          <div className="add-item-browse" data-testid="add-item-browse">
            <div className="stock-searchbar storage-search-bar">
              <input
                type="search"
                className="stock-search"
                data-testid="add-item-search"
                placeholder="Search items: Quantainium, helmet, rifle…"
                aria-label="Search items to add"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoFocus
              />
            </div>

            <CategoryBar
              label="Item categories"
              tree={tree}
              total={items.length}
              selected={category}
              onChange={setCategory}
            />

            {showCustom ? (
              <button
                type="button"
                className="add-item-row add-item-custom"
                data-testid="add-item-custom"
                onClick={() =>
                  setSelected({ mode: "stock", name: trimmedQuery, category: "loot" })
                }
              >
                <span className="add-item-row-name">Add “{trimmedQuery}”</span>
                <span className="badge">Custom loot</span>
              </button>
            ) : null}

            {filtered.length === 0 && !showCustom ? (
              <p className="empty-state compact" data-testid="add-item-empty">
                No matching items. Try another search or category.
              </p>
            ) : (
              <ul className="add-item-list" data-testid="add-item-list">
                {filtered.map((item) => {
                  const minable = isMinableItem(item);
                  return (
                    <li key={`${item.kind}:${item.name}`}>
                      <button
                        type="button"
                        className="add-item-row"
                        data-testid={`add-item-row-${item.kind}-${itemKey(item.name, item.kind)}`}
                        onClick={() =>
                          setSelected(
                            minable
                              ? { mode: "minable", name: item.name }
                              : { mode: "stock", name: item.name, category: item.kind },
                          )
                        }
                      >
                        <span className="add-item-row-name">{item.name}</span>
                        <span className={minable ? "badge badge-accent" : "badge"}>
                          {minable ? "Minable" : KIND_LABEL[item.kind]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
