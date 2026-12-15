"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AddStockForm, HoldingsList } from "@/components/holdings";
import { MultiSelectFilter } from "@/components/multi-select-filter";
import { RarityRangeFilter } from "@/components/rarity-range-filter";
import { MaterialSortControls } from "@/components/material-sort-controls";
import { BandBadge, BandChip } from "@/components/quality-band";
import {
  RefineDialog,
  RefineLotButton,
  RefineMeta,
  RefineNoticeBar,
  useRefine,
} from "@/components/refine-lot";
import { useMiningSearch } from "@/components/mining-search";
import { matchesCategory, NO_CATEGORIES, type CategorySelection } from "@/lib/item-category";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import { locationIndex } from "@/lib/material-locations";
import { compareMaterials, DEFAULT_MATERIAL_SORT, type MaterialSort } from "@/lib/material-sort";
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
import { entryBand, stockByMaterialBand } from "@/lib/mining-bands";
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

/** One stock line of the ungrouped list: a material in one state at one quality band. */
type StorageLine = {
  key: string;
  row: StorageRow;
  form: MaterialForm;
  /** Highest in-game quality logged in the band; null for stock that carries no quality. */
  quality: number | null;
  quantity: number;
};

type SortKey = "name" | "rarity" | "raw" | "refined" | "quality";
type SortState = { key: SortKey; dir: "asc" | "desc" };

const RARITY_RANK: Record<MaterialRarity, number> = {
  unknown: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

const STATE_FILTERS: { value: MaterialForm; label: string }[] = [
  { value: "raw", label: formFilterLabel("raw") },
  { value: "refined", label: formFilterLabel("refined") },
];

const DEFAULT_SORT: SortState = { key: "rarity", dir: "desc" };

type GroupBy = "none" | "name" | "rarity" | "state" | "location";

const GROUP_OPTIONS: { key: GroupBy; label: string }[] = [
  { key: "none", label: "Ungroup" },
  { key: "name", label: "Name" },
  { key: "rarity", label: "Rarity" },
  { key: "state", label: "State" },
  { key: "location", label: "Location" },
];

type RowGroup = { key: string; label: string; rows: StorageRow[] };

/** Splits the (already sorted) rows into labelled sections; a row can sit in several location or state groups. */
function groupRows(
  rows: StorageRow[],
  by: GroupBy,
  locationsByMaterial: Map<string, string[]>,
  locationFilter: string[],
  rarityDescending: boolean,
): RowGroup[] {
  if (by === "none" || by === "name") return [{ key: "all", label: "", rows }];
  const groups = new Map<string, RowGroup>();
  const add = (key: string, label: string, row: StorageRow) => {
    const group = groups.get(key) ?? { key, label, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  };
  for (const row of rows) {
    if (by === "rarity") {
      add(row.material.rarity, rarityLabel(row.material.rarity), row);
    } else if (by === "state") {
      if ((row.rawQuantity ?? 0) > 0) add("raw", "Unrefined", row);
      if ((row.refinedQuantity ?? 0) > 0) add("refined", "Refined", row);
      if ((row.rawQuantity ?? 0) <= 0 && (row.refinedQuantity ?? 0) <= 0) add("empty", "Empty", row);
    } else {
      const places = (locationsByMaterial.get(row.material.key) ?? []).filter(
        (place) => locationFilter.length === 0 || locationFilter.includes(place),
      );
      if (places.length === 0) add("", "No location", row);
      for (const place of places) add(place, place, row);
    }
  }
  const list = [...groups.values()];
  list.sort((a, b) => {
    if (by === "rarity") {
      const diff = RARITY_RANK[a.key as MaterialRarity] - RARITY_RANK[b.key as MaterialRarity];
      return rarityDescending ? -diff : diff;
    }
    if (by === "state") return ["raw", "refined", "empty"].indexOf(a.key) - ["raw", "refined", "empty"].indexOf(b.key);
    if (a.key === "") return 1;
    if (b.key === "") return -1;
    return a.label.localeCompare(b.label);
  });
  return list;
}

/**
 * Splits each visible material into one line per state and quality band, from the logged entries.
 * Usage is not recorded per band, so what has been used up is taken off the lowest bands first;
 * stock with no logged quality (counted items) gets a line without a quality.
 */
function buildLines(rows: StorageRow[], entries: MiningEntry[], showUsedUp: boolean): StorageLine[] {
  const bandsByVariant = new Map<string, Map<number, { quality: number | null; quantity: number }>>();
  for (const entry of entries) {
    const key = `${baseMaterialName(entry.material_name).toLowerCase()}|${classifyMaterialForm({ name: entry.material_name })}`;
    const bands = bandsByVariant.get(key) ?? new Map();
    const band = entryBand(entry);
    const current = bands.get(band) ?? { quality: null, quantity: 0 };
    current.quantity += entry.quantity;
    if (entry.ore_quality != null) current.quality = Math.max(current.quality ?? 0, entry.ore_quality);
    bands.set(band, current);
    bandsByVariant.set(key, bands);
  }
  const lines: StorageLine[] = [];
  for (const row of rows) {
    const rowLines: StorageLine[] = [];
    for (const variant of row.variants) {
      const bands = [...(bandsByVariant.get(`${row.material.key}|${variant.form}`) ?? new Map()).entries()]
        .map(([band, value]) => ({ band, ...value }))
        .sort((a, b) => a.band - b.band);
      const logged = bands.reduce((sum, band) => sum + band.quantity, 0);
      let toRemove = Math.max(0, logged - variant.available);
      const variantLines: StorageLine[] = [];
      for (const band of bands) {
        const take = Math.min(band.quantity, toRemove);
        toRemove -= take;
        const quantity = band.quantity - take;
        if (quantity > 0.0001) {
          variantLines.push({ key: `${row.material.key}|${variant.form}|${band.band}`, row, form: variant.form, quality: band.quality, quantity });
        }
      }
      if (variant.available - logged > 0.0001) {
        variantLines.push({ key: `${row.material.key}|${variant.form}|none`, row, form: variant.form, quality: null, quantity: variant.available - logged });
      }
      variantLines.sort((a, b) => (b.quality ?? -1) - (a.quality ?? -1));
      rowLines.push(...variantLines);
    }
    if (rowLines.length === 0 && showUsedUp) {
      const form = row.variants[0]?.form ?? "refined";
      rowLines.push({ key: `${row.material.key}|${form}|empty`, row, form, quality: null, quantity: 0 });
    }
    lines.push(...rowLines);
  }
  return lines;
}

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
  onAddPickedUp,
}: {
  material: StorageMaterial | undefined;
  name: string;
  entries: MiningEntry[];
  holdings: Holding[] | undefined;
  crewmates: Crewmate[];
  onAddPickedUp?: (material: string) => void;
}) {
  const stock = useMemo(() => stockByMaterialBand(entries), [entries]);
  const refining = useRefine();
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
  const addName = (latestVariant ?? material.variants[0]).name;
  const addEntryHref = miningHref("add", addName, { location: latest?.location });
  const multiple = material.variants.length > 1;

  return (
    <div className="detail-card" data-testid="storage-detail">
      <div className="detail-head">
        <div className="detail-title">
          <h3>{material.name}</h3>
          <MaterialBadgesInline material={material} />
          <StateBadges forms={material.variants.map((variant) => variant.form)} />
        </div>
        <div className="detail-head-actions">
          {onAddPickedUp ? (
            <button
              type="button"
              className="btn-primary"
              data-testid="add-picked-up-material"
              onClick={() => onAddPickedUp(addName)}
            >
              Add picked up
            </button>
          ) : (
            <a className="btn-primary" href={addEntryHref}>
              Add entry
            </a>
          )}
          <a className="btn-ghost" href={miningHref("storage")}>
            Close
          </a>
        </div>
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
        <RefineDialog refining={refining} />
        <RefineNoticeBar
          notice={refining.notice}
          busy={refining.busy}
          onUndo={refining.undo}
          onDismiss={refining.dismiss}
        />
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
                        <div className="detail-refine">
                          <RefineLotButton
                            lot={entry}
                            busy={refining.busy}
                            onOpen={refining.open}
                          />
                          <RefineMeta lot={entry} />
                        </div>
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
  nameRaritySort,
  onAddPickedUp,
}: {
  /** Storage page: adds picked up stock for a material instead of linking to the mining form. */
  onAddPickedUp?: (material: string) => void;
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
  /** Order with the compact Name / Rarity controls (its own state, separate from the dock) instead of the column sort. */
  nameRaritySort?: boolean;
}) {
  const allItems = catalogNames != null;
  const route = useMiningRoute();
  const selectedName = route.tab === "storage" ? route.arg : null;
  const selectedKey = selectedName
    ? baseMaterialName(selectedName).toLowerCase()
    : null;
  const shared = useMiningSearch();
  const query = shared?.query ?? "";
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const toggleGroup = (id: string) =>
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [listOrder, setListOrder] = useState<MaterialSort>(DEFAULT_MATERIAL_SORT);
  const dockSort = nameRaritySort ? { sort: listOrder, setSort: setListOrder } : null;
  const dockOrder = dockSort?.sort;
  const [stateFilter, setStateFilter] = useState<string[]>([]);
  const [rarityFilter, setRarityFilter] = useState<string[]>([]);
  const [locationFilter, setLocationFilter] = useState<string[]>([]);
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
              (variant) =>
                stateFilter.length === 0 || stateFilter.includes(variant.form),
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
  const locationsByMaterial = useMemo(() => locationIndex(entries), [entries]);
  const locationKeys = useMemo(() => {
    if (locationFilter.length === 0) return null;
    return new Set(
      entries
        .filter((entry) => locationFilter.includes(entry.location?.trim() ?? ""))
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
        return rarityFilter.length === 0 || rarityFilter.includes(row.material.rarity);
      })
      .filter((row) =>
        matchesMaterialSearch(
          {
            name: row.material.name,
            rarity: row.material.rarity,
            quality: row.bestQuality,
            isGem: row.material.isGem,
            extra: locationsByMaterial.get(row.material.key)?.join(" "),
            states: (row.variants.some((variant) => variant.available > 0)
              ? row.variants.filter((variant) => variant.available > 0)
              : row.variants
            ).flatMap((variant) => (variant.form === "raw" ? ["unrefined", "raw"] : ["refined"])),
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
  }, [rows, query, rarityFilter, showUsedUp, sort, category, dockOrder, locationKeys, locationsByMaterial]);

  const rarityDescending = dockSort
    ? dockSort.sort.key === "rarity" && dockSort.sort.dir === "desc"
    : sort.key === "rarity" && sort.dir === "desc";
  const groups = useMemo(
    () => groupRows(visible, groupBy, locationsByMaterial, locationFilter, rarityDescending),
    [visible, groupBy, locationsByMaterial, locationFilter, rarityDescending],
  );
  const lines = useMemo(
    () => (groupBy === "none" ? buildLines(visible, entries, showUsedUp) : []),
    [groupBy, visible, entries, showUsedUp],
  );
  const lineMode = groupBy === "none";
  const columnCount = lineMode ? 3 :
    2 +
    (stateFilter.length === 1 && stateFilter[0] === "refined" ? 0 : 1) +
    (stateFilter.length === 1 && stateFilter[0] === "raw" ? 0 : 1);
  const rawCount = visible.filter((row) => (row.rawQuantity ?? 0) > 0).length;
  const refinedCount = visible.filter((row) => (row.refinedQuantity ?? 0) > 0).length;
  const rawTotal = visible.reduce((sum, row) => sum + (row.rawQuantity ?? 0), 0);
  const refinedTotal = visible.reduce((sum, row) => sum + (row.refinedQuantity ?? 0), 0);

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
    stateFilter.length > 0 ||
    rarityFilter.length > 0 ||
    locationFilter.length > 0 ||
    category.length > 0;

  return (
    <div className="storage" data-detail={selectedName ? "open" : "closed"}>
      <div className="storage-list-pane">
        <div className="storage-toolbar">
          <RarityRangeFilter
            testId="storage-filter-rarity"
            selected={rarityFilter}
            onChange={setRarityFilter}
          />
          <div
            className="form-filter-row storage-state-chips"
            role="group"
            aria-label="State"
            data-testid="storage-filter-state"
          >
            <button
              type="button"
              aria-pressed={stateFilter.length === 0}
              className={stateFilter.length === 0 ? "form-filter-btn active" : "form-filter-btn"}
              data-testid="storage-filter-state-all"
              onClick={() => setStateFilter([])}
            >
              All
            </button>
            {STATE_FILTERS.map((option) => {
              const active =
                stateFilter.length > 0 && stateFilter.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  className={active ? "form-filter-btn active" : "form-filter-btn"}
                  data-testid={`storage-filter-state-${option.value}`}
                  onClick={() => {
                    if (stateFilter.length === 0) {
                      setStateFilter([option.value]);
                      return;
                    }
                    const next = stateFilter.includes(option.value)
                      ? stateFilter.filter((item) => item !== option.value)
                      : [...stateFilter, option.value];
                    setStateFilter(next.length === STATE_FILTERS.length ? [] : next);
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {locationOptions.length > 0 ? (
            <MultiSelectFilter
              label="Location"
              testId="storage-filter-location"
              allLabel="All locations"
              searchable
              options={locationOptions.map((option) => ({ value: option, label: option }))}
              selected={locationFilter}
              onChange={setLocationFilter}
            />
          ) : null}
          {usedUpCount > 0 && includeEmpty === undefined ? (
            <button
              type="button"
              aria-pressed={showUsedUp}
              className={showUsedUp ? "form-filter-btn active" : "form-filter-btn"}
              onClick={() => setShowUsedUp((value) => !value)}
            >
              {allItems ? "Empty" : "Used up"} ({usedUpCount})
            </button>
          ) : null}
        </div>
        <div className="storage-meta">
          <div className="storage-sort" data-testid="storage-group">
            <span className="filter-label">Group by</span>
            <div className="stock-seg" role="group" aria-label="Group storage list">
              {GROUP_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={groupBy === option.key}
                  data-testid={`storage-group-${option.key}`}
                  className={groupBy === option.key ? "stock-seg-btn active" : "stock-seg-btn"}
                  onClick={() => setGroupBy(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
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
            <table className={lineMode ? "data-table data-table-zebra storage-table storage-table-lines" : "data-table data-table-zebra storage-table"} data-testid="storage-table">
              <thead>
                {lineMode ? (
                  <tr>
                    <th scope="col">
                      Material <span className="th-count" data-testid="storage-count" title={`${visible.length} ${visible.length === 1 ? "material" : "materials"}${allItems ? "" : " in storage"}`}>{visible.length}</span>
                    </th>
                    <th scope="col" className="num">Quality</th>
                    <th scope="col" className="num">Quantity</th>
                  </tr>
                ) : (
                <tr>
                  <SortHeader
                    label={<>Material <span className="th-count" data-testid="storage-count" title={`${visible.length} ${visible.length === 1 ? "material" : "materials"}${allItems ? "" : " in storage"}`}>{visible.length}</span></>}
                    sortKey="name"
                    sort={sort}
                    onSort={handleSort}
                    plain={dockSort != null}
                  />
                  {!(stateFilter.length === 1 && stateFilter[0] === "refined") ? (
                    <SortHeader
                      label={<>Unrefined <span className="th-count" data-testid="storage-count-raw" title={`${rawCount} ${rawCount === 1 ? "material" : "materials"}, ${formatQty(rawTotal)} SCU unrefined`}>{rawCount}</span></>}
                      sortKey="raw"
                      sort={sort}
                      onSort={handleSort}
                      className="num"
                      plain={dockSort != null}
                    />
                  ) : null}
                  {!(stateFilter.length === 1 && stateFilter[0] === "raw") ? (
                    <SortHeader
                      label={<>Refined <span className="th-count" data-testid="storage-count-refined" title={`${refinedCount} ${refinedCount === 1 ? "material" : "materials"}, ${formatQty(refinedTotal)} SCU refined`}>{refinedCount}</span></>}
                      sortKey="refined"
                      sort={sort}
                      onSort={handleSort}
                      className="num"
                      plain={dockSort != null}
                    />
                  ) : null}
                  <SortHeader label="Highest quality" sortKey="quality" sort={sort} onSort={handleSort} className="mid" plain={dockSort != null} />
                </tr>
                )}
              </thead>
              {lineMode ? (
                <tbody>
                  {lines.map((line, index) => {
                    const { material } = line.row;
                    return (
                      <tr
                        key={line.key}
                        className="storage-row"
                        data-continued={(index > 0 && lines[index - 1].row.material.key === material.key) || undefined}
                        data-form={line.form}
                        data-empty={line.quantity <= 0 || undefined}
                        data-selected={selected?.key === material.key || undefined}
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
                          <a className="storage-link" href={miningHref("storage", material.name)}>
                            {material.name}
                          </a>
                          {material.isGem ? (
                            <span className="stock-gem" role="img" aria-label="Gem">
                              ◆
                            </span>
                          ) : null}
                          {line.form === "raw" ? (
                            <span className="form-badge form-badge-raw" title="Unrefined">
                              Raw
                            </span>
                          ) : null}
                        </td>
                        <td className="num">
                          {line.quality != null ? <BandBadge quality={line.quality} /> : "–"}
                        </td>
                        <td className="num">
                          {formatQty(line.quantity)}
                          <span className="storage-unit"> SCU</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ) : groups.map((group) => (
                <tbody
                  key={group.key}
                  data-grouped={group.label ? true : undefined}
                  data-group={group.key}
                  data-collapsed={collapsedGroups.has(`${groupBy}:${group.key}`) || undefined}
                >
                  {group.label ? (
                    <tr className="storage-group-row">
                      <th scope="rowgroup" colSpan={columnCount} data-testid="storage-group-label">
                        <button
                          type="button"
                          className="storage-group-toggle"
                          data-testid="storage-group-toggle"
                          aria-expanded={!collapsedGroups.has(`${groupBy}:${group.key}`)}
                          onClick={() => toggleGroup(`${groupBy}:${group.key}`)}
                        >
                          {group.label} <span className="th-count">{group.rows.length}</span>
                        </button>
                      </th>
                    </tr>
                  ) : null}
                  {(collapsedGroups.has(`${groupBy}:${group.key}`) ? [] : group.rows).map((row) => {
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
                          <a className="storage-link" href={miningHref("storage", material.name)}>
                            {material.name}
                          </a>
                          {material.isGem ? (
                            <span className="stock-gem" role="img" aria-label="Gem">
                              ◆
                            </span>
                          ) : null}
                        </td>
                        {!(stateFilter.length === 1 && stateFilter[0] === "refined") ? (
                          <td className="num">
                            {row.rawQuantity != null ? <>{formatQty(row.rawQuantity)}<span className="storage-unit"> SCU</span></> : "–"}
                          </td>
                        ) : null}
                        {!(stateFilter.length === 1 && stateFilter[0] === "raw") ? (
                          <td className="num">
                            {row.refinedQuantity != null ? <>{formatQty(row.refinedQuantity)}<span className="storage-unit"> SCU</span></> : "–"}
                          </td>
                        ) : null}
                        <td className="mid">
                          {row.bestQuality != null ? <BandBadge quality={row.bestQuality} /> : "–"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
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
            onAddPickedUp={onAddPickedUp}
          />
        </div>
      ) : null}
    </div>
  );
}
