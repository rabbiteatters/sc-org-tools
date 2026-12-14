"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { BandBadge, BandChip } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import {
  baseMaterialName,
  classifyMaterialForm,
  formFilterLabel,
  formLabel,
  FORM_ORDER,
  isGemName,
  type MaterialForm,
} from "@/lib/material-form";
import {
  classifyMaterialRarity,
  matchesMaterialQuery,
  rarityLabel,
  type MaterialRarity,
} from "@/lib/material-rarity";
import { stockByMaterialBand } from "@/lib/mining-bands";
import {
  miningHref,
  replaceMiningRoute,
  useMiningRoute,
} from "@/lib/mining-route";
import type { MiningEntry } from "@/lib/mining-types";
import { bandTone } from "@/lib/ore-quality-types";

type StorageVariant = {
  /** Stored name, e.g. "Quantainium (Raw)". */
  name: string;
  form: MaterialForm;
  available: number;
  logged: number;
  used: number;
  avgQuality: number | null;
  bestQuality: number | null;
};

/** One material with up to two states (unrefined, refined). */
type StorageMaterial = {
  key: string;
  name: string;
  isGem: boolean;
  rarity: MaterialRarity;
  variants: StorageVariant[];
};

/** A material summed over the states the state filter lets through. */
type StorageRow = {
  material: StorageMaterial;
  variants: StorageVariant[];
  available: number;
  logged: number;
  used: number;
  avgQuality: number | null;
  bestQuality: number | null;
};

type SortKey = "name" | "rarity" | "quantity" | "quality";
type SortState = { key: SortKey; dir: "asc" | "desc" };
type StateFilter = "all" | MaterialForm;
type RarityFilter = "all" | "rare-plus" | MaterialRarity;

const RARITY_RANK: Record<MaterialRarity, number> = {
  unknown: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

const RARE_PLUS: MaterialRarity[] = ["rare", "epic", "legendary"];

const RARITY_FILTERS: { key: RarityFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "rare-plus", label: "Rare+" },
  { key: "legendary", label: "Legendary" },
  { key: "epic", label: "Epic" },
  { key: "rare", label: "Rare" },
  { key: "uncommon", label: "Uncommon" },
  { key: "common", label: "Common" },
];

const STATE_FILTERS: { key: StateFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "raw", label: formFilterLabel("raw") },
  { key: "refined", label: formFilterLabel("refined") },
];

const DEFAULT_SORT: SortState = { key: "rarity", dir: "desc" };

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeZone: "Europe/London",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function buildMaterials(
  inventory: InventoryRow[],
  entries: MiningEntry[],
): StorageMaterial[] {
  const quality = new Map<string, { weighted: number; qty: number; best: number }>();
  for (const entry of entries) {
    if (entry.ore_quality == null) continue;
    const key = entry.material_name.toLowerCase();
    const row = quality.get(key) ?? { weighted: 0, qty: 0, best: 0 };
    row.weighted += entry.ore_quality * entry.quantity;
    row.qty += entry.quantity;
    row.best = Math.max(row.best, entry.ore_quality);
    quality.set(key, row);
  }
  const materials = new Map<string, StorageMaterial>();
  for (const row of inventory) {
    const base = baseMaterialName(row.material_name);
    const key = base.toLowerCase();
    const stats = quality.get(row.material_name.toLowerCase());
    const form = classifyMaterialForm({ name: row.material_name });
    const material = materials.get(key) ?? {
      key,
      name: base,
      isGem: isGemName(base),
      rarity: classifyMaterialRarity(base),
      variants: [],
    };
    const existing = material.variants.find((variant) => variant.form === form);
    if (existing) {
      existing.available += row.available_quantity;
      existing.logged += row.mined_quantity;
      existing.used += row.used_quantity;
    } else {
      material.variants.push({
        name: row.material_name,
        form,
        available: row.available_quantity,
        logged: row.mined_quantity,
        used: row.used_quantity,
        avgQuality: stats && stats.qty > 0 ? stats.weighted / stats.qty : null,
        bestQuality: stats ? stats.best : null,
      });
    }
    materials.set(key, material);
  }
  for (const material of materials.values()) {
    material.variants.sort(
      (a, b) => FORM_ORDER.indexOf(a.form) - FORM_ORDER.indexOf(b.form),
    );
  }
  return [...materials.values()];
}

function summarize(
  material: StorageMaterial,
  variants: StorageVariant[],
): StorageRow {
  let weighted = 0;
  let weight = 0;
  let best: number | null = null;
  for (const variant of variants) {
    if (variant.avgQuality != null) {
      const w = Math.max(variant.logged, 0) || 1;
      weighted += variant.avgQuality * w;
      weight += w;
    }
    if (variant.bestQuality != null) {
      best = Math.max(best ?? 0, variant.bestQuality);
    }
  }
  return {
    material,
    variants,
    available: variants.reduce((sum, v) => sum + v.available, 0),
    logged: variants.reduce((sum, v) => sum + v.logged, 0),
    used: variants.reduce((sum, v) => sum + v.used, 0),
    avgQuality: weight > 0 ? weighted / weight : null,
    bestQuality: best,
  };
}

function compareRows(a: StorageRow, b: StorageRow, sort: SortState) {
  const sign = sort.dir === "asc" ? 1 : -1;
  const byName = a.material.name.localeCompare(b.material.name);
  const byQuantity = b.available - a.available;
  switch (sort.key) {
    case "name":
      return sign * byName;
    case "quantity":
      return sign * (a.available - b.available) || byName;
    case "quality": {
      const av = a.avgQuality;
      const bv = b.avgQuality;
      if (av == null && bv == null) return byName;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sign * (av - bv) || byName;
    }
    default:
      return (
        sign *
          (RARITY_RANK[a.material.rarity] - RARITY_RANK[b.material.rarity]) ||
        byQuantity ||
        byName
      );
  }
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  return (
    <th
      scope="col"
      className={className}
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button type="button" className="sort-btn" onClick={() => onSort(sortKey)}>
        {label}
        <span aria-hidden="true" className="sort-mark">
          {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}

function StateBadges({ forms }: { forms: MaterialForm[] }) {
  return (
    <>
      {forms.map((form) => (
        <span key={form} className={`form-badge form-badge-${form}`}>
          {formLabel(form)}
        </span>
      ))}
    </>
  );
}

function MaterialBadgesInline({ material }: { material: StorageMaterial }) {
  return (
    <>
      {material.isGem ? (
        <span className="stock-gem" role="img" aria-label="Gem">
          ◆
        </span>
      ) : null}
      <span className={`rarity-badge rarity-badge-${material.rarity}`}>
        {rarityLabel(material.rarity)}
      </span>
    </>
  );
}

function BandSplit({
  stock,
}: {
  stock: ReturnType<typeof stockByMaterialBand>[string];
}) {
  const loggedTotal = stock.reduce((sum, band) => sum + band.quantity, 0);
  if (stock.length === 0) {
    return <p className="empty-state compact">No entries logged.</p>;
  }
  return (
    <ul className="band-split">
      {stock.map((band) => (
        <li key={band.band} className={bandTone(band.band)}>
          <BandChip band={band.band} />
          <span className="band-split-quality">
            {band.qualities.length > 0 ? band.qualities.join(" / ") : "Purity %"}
          </span>
          {band.pickedUpQuantity > 0 ? (
            <span className="source-tag">
              {band.pickedUpQuantity === band.quantity
                ? "Picked up"
                : `Picked up ${formatQty(band.pickedUpQuantity)}`}
            </span>
          ) : null}
          <span className="band-split-qty">{formatQty(band.quantity)}</span>
          <span className="band-split-bar" aria-hidden="true">
            <span
              style={{
                width: `${loggedTotal > 0 ? Math.max(2, (band.quantity / loggedTotal) * 100) : 0}%`,
              }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

function StorageDetail({
  material,
  name,
  entries,
}: {
  material: StorageMaterial | undefined;
  name: string;
  entries: MiningEntry[];
}) {
  const stock = useMemo(() => stockByMaterialBand(entries), [entries]);
  const sorted = useMemo(
    () =>
      [...entries].sort(
        (a, b) => new Date(b.mined_at).getTime() - new Date(a.mined_at).getTime(),
      ),
    [entries],
  );

  if (!material) {
    return (
      <div className="detail-card" data-testid="storage-detail">
        <div className="detail-head">
          <h3>{name}</h3>
          <a className="btn-ghost" href={miningHref("storage")}>
            Close
          </a>
        </div>
        <p className="empty-state">No material called {name} in storage.</p>
      </div>
    );
  }

  const total = summarize(material, material.variants);
  const latest = sorted[0];
  const latestVariant = latest
    ? material.variants.find(
        (variant) => variant.name.toLowerCase() === latest.material_name.toLowerCase(),
      )
    : undefined;
  const addEntryHref = miningHref("add", (latestVariant ?? material.variants[0]).name, {
    location: latest?.location,
    source: latest?.source,
  });
  const multiple = material.variants.length > 1;

  return (
    <div className="detail-card" data-testid="storage-detail">
      <div className="detail-head">
        <div className="detail-title">
          <h3>{material.name}</h3>
          <MaterialBadgesInline material={material} />
          <StateBadges forms={material.variants.map((variant) => variant.form)} />
        </div>
        <a className="btn-ghost" href={miningHref("storage")}>
          Close
        </a>
      </div>

      <div className="form-actions">
        <a className="btn-primary" href={addEntryHref}>
          Add entry
        </a>
      </div>

      <dl className="detail-stats">
        <div>
          <dt>In storage</dt>
          <dd>{formatQty(total.available)}</dd>
        </div>
        <div>
          <dt>Logged</dt>
          <dd>{formatQty(total.logged)}</dd>
        </div>
        <div>
          <dt>Used in crafts</dt>
          <dd>{formatQty(total.used)}</dd>
        </div>
      </dl>
      <p className="help-text">
        Storage = logged minus used in crafts. The band split shows what was logged.
      </p>

      {material.variants.map((variant) => (
        <section
          key={variant.form}
          aria-label={`Logged by quality band, ${formLabel(variant.form).toLowerCase()}`}
        >
          <h4 className="detail-heading">
            {multiple ? (
              <>
                <StateBadges forms={[variant.form]} /> {formatQty(variant.available)}{" "}
                in storage ·{" "}
              </>
            ) : null}
            Logged by quality band
          </h4>
          <BandSplit stock={stock[variant.name.toLowerCase()] ?? []} />
        </section>
      ))}

      <section aria-label="Entries">
        <h4 className="detail-heading">Entries ({sorted.length})</h4>
        {sorted.length === 0 ? (
          <p className="empty-state compact">No entries logged.</p>
        ) : (
          <div className="data-table-wrap detail-entries">
            <table className="data-table detail-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Location</th>
                  {multiple ? <th scope="col">State</th> : null}
                  <th scope="col">Source</th>
                  <th scope="col" className="num">
                    Qty
                  </th>
                  <th scope="col">Quality</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatWhen(entry.mined_at)}</td>
                    <td>{entry.location ?? "–"}</td>
                    {multiple ? (
                      <td>
                        <StateBadges
                          forms={[
                            classifyMaterialForm({ name: entry.material_name }),
                          ]}
                        />
                      </td>
                    ) : null}
                    <td>
                      {entry.source === "picked_up" ? (
                        <span className="source-tag">Picked up</span>
                      ) : (
                        "Mined"
                      )}
                    </td>
                    <td className="num">{formatQty(entry.quantity)}</td>
                    <td>
                      {entry.ore_quality != null ? (
                        <BandBadge quality={entry.ore_quality} />
                      ) : (
                        <>
                          <BandChip band={0} />
                          {entry.quality != null ? ` ${entry.quality}%` : null}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function StoragePanel({
  inventory,
  entries,
}: {
  inventory: InventoryRow[];
  entries: MiningEntry[];
}) {
  const route = useMiningRoute();
  const selectedName = route.tab === "storage" ? route.arg : null;
  const selectedKey = selectedName
    ? baseMaterialName(selectedName).toLowerCase()
    : null;
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>("all");
  const [showUsedUp, setShowUsedUp] = useState(false);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const detailRef = useRef<HTMLDivElement>(null);

  const materials = useMemo(
    () => buildMaterials(inventory, entries),
    [inventory, entries],
  );

  const rows = useMemo(
    () =>
      materials
        .map((material) =>
          summarize(
            material,
            material.variants.filter(
              (variant) => stateFilter === "all" || variant.form === stateFilter,
            ),
          ),
        )
        .filter((row) => row.variants.length > 0),
    [materials, stateFilter],
  );
  const usedUpCount = rows.filter((row) => row.available <= 0).length;

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows
      .filter((row) => showUsedUp || row.available > 0)
      .filter((row) => {
        if (rarityFilter === "all") return true;
        if (rarityFilter === "rare-plus") return RARE_PLUS.includes(row.material.rarity);
        return row.material.rarity === rarityFilter;
      })
      .filter((row) => matchesMaterialQuery(row.material.name, row.material.rarity, needle))
      .sort((a, b) => compareRows(a, b, sort));
  }, [rows, query, rarityFilter, showUsedUp, sort]);

  const selected = selectedKey
    ? materials.find((m) => m.key === selectedKey)
    : undefined;
  const selectedEntries = useMemo(
    () =>
      selectedKey
        ? entries.filter(
            (entry) =>
              baseMaterialName(entry.material_name).toLowerCase() === selectedKey,
          )
        : [],
    [entries, selectedKey],
  );

  useEffect(() => {
    if (!selectedName) return;
    if (window.matchMedia("(max-width: 1099px)").matches) {
      detailRef.current?.scrollIntoView({ block: "start" });
    }
  }, [selectedName]);

  useEffect(() => {
    if (!selectedName) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") replaceMiningRoute("storage");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedName]);

  function handleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );
  }

  if (inventory.length === 0) {
    return (
      <p className="empty-state">
        Storage is empty. Add an entry to stock it.
      </p>
    );
  }

  const filtersActive =
    query.trim() !== "" || stateFilter !== "all" || rarityFilter !== "all";

  return (
    <div className="storage" data-detail={selectedName ? "open" : "closed"}>
      <div className="storage-list-pane">
        <div className="storage-toolbar">
          <label className="field storage-search">
            <span>Search materials</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Quantainium, Gold, Legendary…"
              autoComplete="off"
            />
          </label>
          <div className="filter-group" role="group" aria-label="Rarity">
            <span className="filter-label">Rarity</span>
            {RARITY_FILTERS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={rarityFilter === option.key}
                className={
                  rarityFilter === option.key
                    ? "form-filter-btn active"
                    : "form-filter-btn"
                }
                onClick={() => setRarityFilter(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="filter-group" role="group" aria-label="State">
            <span className="filter-label">State</span>
            {STATE_FILTERS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={stateFilter === option.key}
                className={
                  stateFilter === option.key
                    ? "form-filter-btn active"
                    : "form-filter-btn"
                }
                onClick={() => setStateFilter(option.key)}
              >
                {option.label}
              </button>
            ))}
            {usedUpCount > 0 ? (
              <button
                type="button"
                aria-pressed={showUsedUp}
                className={
                  showUsedUp ? "form-filter-btn active" : "form-filter-btn"
                }
                onClick={() => setShowUsedUp((value) => !value)}
              >
                Used up ({usedUpCount})
              </button>
            ) : null}
          </div>
        </div>

        <p className="help-text" role="status" data-testid="storage-count">
          {visible.length} {visible.length === 1 ? "material" : "materials"} in
          storage
        </p>

        {visible.length === 0 ? (
          <p className="empty-state">
            {filtersActive
              ? "No materials match these filters."
              : "Nothing in storage right now."}
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table storage-table" data-testid="storage-table">
              <thead>
                <tr>
                  <SortHeader label="Material" sortKey="name" sort={sort} onSort={handleSort} />
                  <SortHeader label="Rarity" sortKey="rarity" sort={sort} onSort={handleSort} />
                  <th scope="col" className="col-form">
                    State
                  </th>
                  <SortHeader
                    label="Quantity"
                    sortKey="quantity"
                    sort={sort}
                    onSort={handleSort}
                    className="num"
                  />
                  <SortHeader label="Avg quality" sortKey="quality" sort={sort} onSort={handleSort} />
                  <th scope="col" className="col-best">
                    Best
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const { material } = row;
                  return (
                    <tr
                      key={material.key}
                      className="storage-row"
                      data-selected={selected?.key === material.key || undefined}
                      onClick={(event) => {
                        if ((event.target as HTMLElement).closest("a")) return;
                        window.location.hash = miningHref("storage", material.name);
                      }}
                    >
                      <td>
                        <a
                          className="storage-link"
                          href={miningHref("storage", material.name)}
                        >
                          {material.name}
                        </a>
                        {material.isGem ? (
                          <span className="stock-gem" role="img" aria-label="Gem">
                            ◆
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <span className={`rarity-badge rarity-badge-${material.rarity}`}>
                          {rarityLabel(material.rarity)}
                        </span>
                      </td>
                      <td className="col-form">
                        <StateBadges forms={row.variants.map((variant) => variant.form)} />
                      </td>
                      <td
                        className="num"
                        title={
                          row.variants.length > 1
                            ? row.variants
                                .map(
                                  (variant) =>
                                    `${formLabel(variant.form)} ${formatQty(variant.available)}`,
                                )
                                .join(" · ")
                            : undefined
                        }
                      >
                        {formatQty(row.available)}
                        {row.variants.length > 1 ? (
                          <span className="storage-split">
                            {row.variants
                              .map(
                                (variant) =>
                                  `${formatQty(variant.available)} ${variant.form === "raw" ? "unref" : "ref"}`,
                              )
                              .join(" · ")}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        {row.avgQuality != null ? (
                          <BandBadge quality={Math.round(row.avgQuality)} />
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className="col-best">
                        {row.bestQuality != null ? (
                          <BandBadge quality={row.bestQuality} />
                        ) : (
                          "–"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedName ? (
        <div className="storage-detail-pane" ref={detailRef}>
          <StorageDetail
            material={selected}
            name={selectedName}
            entries={selectedEntries}
          />
        </div>
      ) : null}
    </div>
  );
}
