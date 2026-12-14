"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AddStockForm, HoldingsList } from "@/components/holdings";
import { MaterialSortControls } from "@/components/material-sort-controls";
import { BandBadge, BandChip } from "@/components/quality-band";
import { useMiningSearch } from "@/components/mining-search";
import { matchesCategory, NO_CATEGORIES, type CategorySelection } from "@/lib/item-category";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import { compareMaterials } from "@/lib/material-sort";
import type { Crewmate } from "@/lib/faction-types";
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
import type { Holding } from "@/lib/stock-types";
import { bandTone } from "@/lib/ore-quality-types";

type StorageVariant = {
  /** Stored name, e.g. "Quantainium (Raw)". */
  name: string;
  form: MaterialForm;
  available: number;
  logged: number;
  used: number;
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
  rawQuantity: number | null;
  refinedQuantity: number | null;
  bestQuality: number | null;
};

type SortKey = "name" | "rarity" | "raw" | "refined" | "quality";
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

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "rarity:desc", label: "Rarity (high to low)" },
  { value: "rarity:asc", label: "Rarity (low to high)" },
  { value: "name:asc", label: "Name (A to Z)" },
  { value: "name:desc", label: "Name (Z to A)" },
  { value: "raw:desc", label: "Unrefined (most)" },
  { value: "refined:desc", label: "Refined (most)" },
  { value: "quality:desc", label: "Quality (best)" },
];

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
  catalogNames: string[],
): StorageMaterial[] {
  const bestQuality = new Map<string, number>();
  for (const entry of entries) {
    if (entry.ore_quality == null) continue;
    const key = entry.material_name.toLowerCase();
    bestQuality.set(key, Math.max(bestQuality.get(key) ?? 0, entry.ore_quality));
  }
  const materials = new Map<string, StorageMaterial>();
  const rows: InventoryRow[] = [...inventory];
  const known = new Set(inventory.map((row) => row.material_name.toLowerCase()));
  for (const name of catalogNames) {
    if (known.has(name.toLowerCase())) continue;
    known.add(name.toLowerCase());
    rows.push({
      material_name: name,
      mined_quantity: 0,
      used_quantity: 0,
      available_quantity: 0,
    });
  }
  for (const row of rows) {
    const base = baseMaterialName(row.material_name);
    const key = base.toLowerCase();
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
        bestQuality: bestQuality.get(row.material_name.toLowerCase()) ?? null,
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
  let best: number | null = null;
  for (const variant of variants) {
    if (variant.bestQuality != null) {
      best = Math.max(best ?? 0, variant.bestQuality);
    }
  }
  const quantityOf = (form: MaterialForm) => {
    const match = variants.find((variant) => variant.form === form);
    return match ? match.available : null;
  };
  return {
    material,
    variants,
    available: variants.reduce((sum, v) => sum + v.available, 0),
    logged: variants.reduce((sum, v) => sum + v.logged, 0),
    used: variants.reduce((sum, v) => sum + v.used, 0),
    rawQuantity: quantityOf("raw"),
    refinedQuantity: quantityOf("refined"),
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
    case "raw":
    case "refined": {
      const av = sort.key === "raw" ? a.rawQuantity : a.refinedQuantity;
      const bv = sort.key === "raw" ? b.rawQuantity : b.refinedQuantity;
      if (av == null && bv == null) return byName;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sign * (av - bv) || byName;
    }
    case "quality": {
      const av = a.bestQuality;
      const bv = b.bestQuality;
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
  plain,
}: {
  label: ReactNode;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
  className?: string;
  /** Sorting lives elsewhere (the dock controls), so the header is just a label. */
  plain?: boolean;
}) {
  if (plain) {
    return (
      <th scope="col" className={className}>
        {label}
      </th>
    );
  }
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
  holdings,
  crewmates,
}: {
  material: StorageMaterial | undefined;
  name: string;
  entries: MiningEntry[];
  holdings: Holding[] | undefined;
  crewmates: Crewmate[];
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

      {holdings ? (
        <section aria-label="Held by">
          <h4 className="detail-heading">Held by</h4>
          <HoldingsList
            holdings={holdings}
            crewmates={crewmates}
            empty="Nobody holds any of this yet."
          />
          <AddStockForm
            category="material"
            itemName={material.name}
            crewmates={crewmates}
          />
        </section>
      ) : null}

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
  catalogNames,
  holdings,
  crewmates,
  category = NO_CATEGORIES,
  includeEmpty,
  sortFromDock,
}: {
  inventory: InventoryRow[];
  entries: MiningEntry[];
  /** Selected category keys (see item-category.ts); empty shows everything. */
  category?: CategorySelection;
  /** Mined entries and counted stock, for the holder and sharing controls. */
  holdings?: Holding[];
  crewmates?: Crewmate[];
  /** Every material the org could stock; listed at 0 SCU when none is in storage. */
  catalogNames?: string[];
  /** Set by the Storage page, which owns the "show empty" switch; hides the panel's own toggle. */
  includeEmpty?: boolean;
  /** Order by the dock's Name / Rarity controls (shared state) instead of the local sort. */
  sortFromDock?: boolean;
}) {
  const allItems = catalogNames != null;
  const route = useMiningRoute();
  const selectedName = route.tab === "storage" ? route.arg : null;
  const selectedKey = selectedName
    ? baseMaterialName(selectedName).toLowerCase()
    : null;
  const shared = useMiningSearch();
  const query = shared?.query ?? "";
  const dockSort = sortFromDock && shared ? shared : null;
  const dockOrder = dockSort?.sort;
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>("all");
  const [locationFilter, setLocationFilter] = useState("");
  const [usedUpToggle, setShowUsedUp] = useState(allItems);
  const showUsedUp = includeEmpty ?? usedUpToggle;
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const detailRef = useRef<HTMLDivElement>(null);

  const materials = useMemo(
    () => buildMaterials(inventory, entries, catalogNames ?? []),
    [inventory, entries, catalogNames],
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
  const locationOptions = useMemo(
    () =>
      [...new Set(entries.map((entry) => entry.location?.trim()).filter((value): value is string => Boolean(value)))].sort(
        (a, b) => a.localeCompare(b),
      ),
    [entries],
  );
  const locationKeys = useMemo(() => {
    if (!locationFilter) return null;
    return new Set(
      entries
        .filter((entry) => entry.location?.trim() === locationFilter)
        .map((entry) => baseMaterialName(entry.material_name).toLowerCase()),
    );
  }, [entries, locationFilter]);
  const usedUpCount = rows.filter((row) => row.available <= 0).length;

  const visible = useMemo(() => {
    const search = parseSearch(query);
    return rows
      .filter((row) => showUsedUp || row.available > 0)
      .filter((row) => matchesCategory(row.material.name, "material", category))
      .filter((row) => !locationKeys || locationKeys.has(row.material.key))
      .filter((row) => {
        if (rarityFilter === "all") return true;
        if (rarityFilter === "rare-plus") return RARE_PLUS.includes(row.material.rarity);
        return row.material.rarity === rarityFilter;
      })
      .filter((row) =>
        matchesMaterialSearch(
          {
            name: row.material.name,
            rarity: row.material.rarity,
            quality: row.bestQuality,
            isGem: row.material.isGem,
          },
          search,
        ),
      )
      .sort((a, b) =>
        dockOrder
          ? compareMaterials(
              { name: a.material.name, rarity: a.material.rarity },
              { name: b.material.name, rarity: b.material.rarity },
              dockOrder,
            )
          : compareRows(a, b, sort),
      );
  }, [rows, query, rarityFilter, showUsedUp, sort, category, dockOrder, locationKeys]);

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

  const selectedHoldings = useMemo(
    () =>
      selectedKey && holdings
        ? holdings.filter(
            (holding) =>
              holding.category === "material" &&
              baseMaterialName(holding.itemName).toLowerCase() === selectedKey,
          )
        : undefined,
    [holdings, selectedKey],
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

  if (!allItems && inventory.length === 0) {
    return (
      <p className="empty-state">
        Storage is empty. Add an entry to stock it.
      </p>
    );
  }

  const filtersActive =
    query.trim() !== "" ||
    stateFilter !== "all" ||
    rarityFilter !== "all" ||
    locationFilter !== "" ||
    category.length > 0;

  return (
    <div className="storage" data-detail={selectedName ? "open" : "closed"}>
      <div className="storage-list-pane">
        <div className="storage-toolbar">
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
            {usedUpCount > 0 && includeEmpty === undefined ? (
              <button
                type="button"
                aria-pressed={showUsedUp}
                className={
                  showUsedUp ? "form-filter-btn active" : "form-filter-btn"
                }
                onClick={() => setShowUsedUp((value) => !value)}
              >
                {allItems ? "Empty" : "Used up"} ({usedUpCount})
              </button>
            ) : null}
          </div>
          {locationOptions.length > 0 ? (
            <label className="filter-group storage-location">
              <span className="filter-label">Location</span>
              <select
                aria-label="Storage location"
                data-testid="storage-location"
                value={locationFilter}
                onChange={(event) => setLocationFilter(event.target.value)}
              >
                <option value="">All locations</option>
                {locationOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        <div className="storage-meta">
          <p className="help-text" role="status" data-testid="storage-count">
            {visible.length} {visible.length === 1 ? "material" : "materials"}
            {allItems ? "" : " in storage"}
            {locationFilter ? ` at ${locationFilter}` : ""}
          </p>
          {dockSort ? (
            <div className="storage-sort" data-testid="storage-sort-dock">
              <span className="filter-label">Sort by</span>
              <MaterialSortControls
                sort={dockSort.sort}
                onChange={dockSort.setSort}
                label="Sort storage list"
                dirTestId="storage-sort-dir"
              />
            </div>
          ) : (
            <label className="storage-sort">
              <span className="filter-label">Sort by</span>
              <select
                aria-label="Sort by"
                data-testid="storage-sort"
                value={`${sort.key}:${sort.dir}`}
                onChange={(event) => {
                  const [key, dir] = event.target.value.split(":");
                  setSort({ key: key as SortKey, dir: dir as SortState["dir"] });
                }}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {visible.length === 0 ? (
          <p className="empty-state">
            {filtersActive
              ? "No materials match these filters or the dock search."
              : "Nothing in storage right now."}
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table data-table-zebra storage-table" data-testid="storage-table">
              <thead>
                <tr>
                  <SortHeader label="Material" sortKey="name" sort={sort} onSort={handleSort} plain={dockSort != null} />
                  {stateFilter !== "refined" ? (
                    <SortHeader label={<>Unref<span className="th-extra">ined</span></>} sortKey="raw" sort={sort} onSort={handleSort} className="num" plain={dockSort != null} />
                  ) : null}
                  {stateFilter !== "raw" ? (
                    <SortHeader label={<>Ref<span className="th-extra">ined</span></>} sortKey="refined" sort={sort} onSort={handleSort} className="num" plain={dockSort != null} />
                  ) : null}
                  <SortHeader label={<>Highest<span className="th-extra"> quality</span></>} sortKey="quality" sort={sort} onSort={handleSort} plain={dockSort != null} />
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
                      data-empty={row.available <= 0 || undefined}
                      onClick={(event) => {
                        if ((event.target as HTMLElement).closest("a")) return;
                        window.location.hash = miningHref("storage", material.name);
                      }}
                    >
                      <td>
                        <span
                          className={`rarity-badge rarity-chip rarity-badge-${material.rarity}`}
                          title={`Rarity: ${rarityLabel(material.rarity)}`}
                        >
                          {rarityLabel(material.rarity)}
                        </span>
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
                      {stateFilter !== "refined" ? (
                        <td className="num">
                          {row.rawQuantity != null ? formatQty(row.rawQuantity) : "–"}
                        </td>
                      ) : null}
                      {stateFilter !== "raw" ? (
                        <td className="num">
                          {row.refinedQuantity != null ? formatQty(row.refinedQuantity) : "–"}
                        </td>
                      ) : null}
                      <td>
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
            holdings={selectedHoldings}
            crewmates={crewmates ?? []}
          />
        </div>
      ) : null}
    </div>
  );
}
