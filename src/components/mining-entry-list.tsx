"use client";

import "./mining-runs.css";
import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition } from "react";
import { deleteMiningRunAction } from "@/app/actions";
import { BandRange } from "@/components/band-range";
import { BandBadge } from "@/components/quality-band";
import {
  RefineDialog,
  RefineLotButton,
  RefineMeta,
  RefineNoticeBar,
  useRefine,
} from "@/components/refine-lot";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import { entryBand, LEGACY_BAND } from "@/lib/mining-bands";
import { canRefine, groupRuns, isUnrefinedLot } from "@/lib/mining-run";
import type { MiningEntry, MiningRun } from "@/lib/mining-types";
import {
  QUALITY_BANDS,
  type OreQualityPayload,
  bandTone,
} from "@/lib/ore-quality-types";
import { useMiningSearch } from "@/components/mining-search";
import {
  baseMaterialName,
  classifyMaterialForm,
  formLabel,
  isGemName,
} from "@/lib/material-form";
import { classifyMaterialRarity, rarityLabel } from "@/lib/material-rarity";
import { matchesMaterialSearch, parseSearch, searchIsEmpty } from "@/lib/material-search";
import { MiningForm } from "./mining-form";

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/London",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}


const ENTRY_TZ = "Europe/London";

type EntrySortDir = "desc" | "asc";

function londonYmd(iso: string): { y: number; m: number; d: number; key: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ENTRY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const dig = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const y = dig("year");
  const m = dig("month");
  const d = dig("day");
  return { y, m, d, key: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

/** Monday-based week key and label in Europe/London. */
function weekBucket(iso: string): { key: string; label: string } {
  const { y, m, d } = londonYmd(iso);
  const noon = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = noon.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(noon);
  monday.setUTCDate(noon.getUTCDate() + mondayOffset);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (date: Date) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  const key = `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, "0")}-${String(monday.getUTCDate()).padStart(2, "0")}`;
  return { key, label: `${fmt(monday)} – ${fmt(sunday)}` };
}

function dayLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1, 12)));
}

function dateInRange(iso: string, from: string, to: string): boolean {
  if (!from && !to) return true;
  const key = londonYmd(iso).key;
  if (from && key < from) return false;
  if (to && key > to) return false;
  return true;
}


const LAST_BAND_INDEX = QUALITY_BANDS.length - 1;

/** Band range as zero-based indexes (0 = B1); legacy lots are filtered on their own. */
type BandFilter = { low: number; high: number; legacyOnly: boolean };

const ALL_BANDS: BandFilter = { low: 0, high: LAST_BAND_INDEX, legacyOnly: false };

function bandFilterIsAll(filter: BandFilter): boolean {
  return !filter.legacyOnly && filter.low === 0 && filter.high === LAST_BAND_INDEX;
}

function bandMatches(filter: BandFilter, entry: MiningEntry): boolean {
  if (bandFilterIsAll(filter)) return true;
  const band = entryBand(entry);
  if (filter.legacyOnly) return band === LEGACY_BAND;
  return band !== LEGACY_BAND && band - 1 >= filter.low && band - 1 <= filter.high;
}

/** One run with only the lots that pass the current filters. */
type VisibleRun = { run: MiningRun; lots: MiningEntry[] };

type DateGroupKind = "day" | "week" | "month";

/** Nested date heading: parents wrap children when the range spans multiple weeks/months. */
type DateGroupNode = {
  key: string;
  label: string;
  kind: DateGroupKind;
  rows: VisibleRun[];
  children: DateGroupNode[];
};

function monthKeyFromIso(iso: string): { key: string; label: string } {
  const { y, m } = londonYmd(iso);
  const key = `${y}-${String(m).padStart(2, "0")}`;
  return { key, label: monthLabel(key) };
}

function countRuns(node: DateGroupNode): number {
  if (node.children.length === 0) return node.rows.length;
  return node.children.reduce((sum, child) => sum + countRuns(child), 0);
}

function sortGroupNodes(nodes: DateGroupNode[], sortDir: EntrySortDir): DateGroupNode[] {
  return [...nodes].sort((a, b) =>
    sortDir === "asc" ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key),
  );
}

/**
 * Build date groups with automatic parents:
 * - more than one calendar week → week parents over days
 * - more than one calendar month → month parents over weeks
 * - otherwise flat days
 */
function buildDateGroups(
  rows: VisibleRun[],
  sortDir: EntrySortDir,
): { roots: DateGroupNode[]; leafKind: DateGroupKind } {
  const dayBuckets = new Map<string, DateGroupNode>();
  for (const row of rows) {
    const dayKey = londonYmd(row.run.mined_at).key;
    const day =
      dayBuckets.get(dayKey) ??
      ({
        key: `day:${dayKey}`,
        label: dayLabel(dayKey),
        kind: "day" as const,
        rows: [],
        children: [],
      } satisfies DateGroupNode);
    day.rows.push(row);
    dayBuckets.set(dayKey, day);
  }

  const days = sortGroupNodes([...dayBuckets.values()], sortDir);
  if (days.length === 0) return { roots: [], leafKind: "day" };

  const weekKeys = new Set<string>();
  const monthKeys = new Set<string>();
  for (const day of days) {
    const iso = day.rows[0].run.mined_at;
    weekKeys.add(weekBucket(iso).key);
    monthKeys.add(monthKeyFromIso(iso).key);
  }

  if (monthKeys.size > 1) {
    // Month parents → week leaves (entries sit under the week).
    const weekBuckets = new Map<string, DateGroupNode>();
    for (const row of rows) {
      const week = weekBucket(row.run.mined_at);
      const node =
        weekBuckets.get(week.key) ??
        ({
          key: `week:${week.key}`,
          label: week.label,
          kind: "week" as const,
          rows: [],
          children: [],
        } satisfies DateGroupNode);
      node.rows.push(row);
      weekBuckets.set(week.key, node);
    }
    const weeks = sortGroupNodes([...weekBuckets.values()], sortDir);
    const monthBuckets = new Map<string, DateGroupNode>();
    for (const week of weeks) {
      const iso = week.rows[0].run.mined_at;
      const month = monthKeyFromIso(iso);
      const node =
        monthBuckets.get(month.key) ??
        ({
          key: `month:${month.key}`,
          label: month.label,
          kind: "month" as const,
          rows: [],
          children: [],
        } satisfies DateGroupNode);
      node.children.push(week);
      monthBuckets.set(month.key, node);
    }
    return { roots: sortGroupNodes([...monthBuckets.values()], sortDir), leafKind: "week" };
  }

  if (weekKeys.size > 1) {
    const weekBuckets = new Map<string, DateGroupNode>();
    for (const day of days) {
      const iso = day.rows[0].run.mined_at;
      const week = weekBucket(iso);
      const node =
        weekBuckets.get(week.key) ??
        ({
          key: `week:${week.key}`,
          label: week.label,
          kind: "week" as const,
          rows: [],
          children: [],
        } satisfies DateGroupNode);
      node.children.push(day);
      weekBuckets.set(week.key, node);
    }
    return { roots: sortGroupNodes([...weekBuckets.values()], sortDir), leafKind: "day" };
  }

  return { roots: days, leafKind: "day" };
}

type MaterialLots = { key: string; name: string; lots: MiningEntry[] };

/** Lots of one run side by side per material, best quality first. */
function byMaterial(lots: MiningEntry[]): MaterialLots[] {
  const groups = new Map<string, MaterialLots>();
  for (const lot of lots) {
    const name = baseMaterialName(lot.material_name);
    const key = name.toLowerCase();
    const group = groups.get(key) ?? { key, name, lots: [] };
    group.lots.push(lot);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.lots.sort(
      (a, b) =>
        (b.ore_quality ?? -1) - (a.ore_quality ?? -1) ||
        Number(isUnrefinedLot(b)) - Number(isUnrefinedLot(a)),
    );
  }
  return [...groups.values()];
}

export function MiningEntryList({
  entries,
  minables,
  oreQuality,
  locations,
}: {
  entries: MiningEntry[];
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bandFilter, setBandFilter] = useState<BandFilter>(ALL_BANDS);
  const [sortDir, setSortDir] = useState<EntrySortDir>("desc");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [unrefinedOnly, setUnrefinedOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const toggleGroup = (id: string) =>
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [, startTransition] = useTransition();
  const refining = useRefine();

  const runs = useMemo(() => groupRuns(entries), [entries]);

  const bandCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const entry of entries) {
      const band = entryBand(entry);
      counts.set(band, (counts.get(band) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  const unrefinedCount = useMemo(
    () => entries.filter((entry) => isUnrefinedLot(entry)).length,
    [entries],
  );

  const query = useMiningSearch()?.query ?? "";
  const visible = useMemo<VisibleRun[]>(() => {
    const search = parseSearch(query);
    const matches = (entry: MiningEntry) =>
      bandMatches(bandFilter, entry) &&
      (!unrefinedOnly || isUnrefinedLot(entry)) &&
      (searchIsEmpty(search) ||
        matchesMaterialSearch(
          {
            name: entry.material_name,
            rarity: classifyMaterialRarity(entry.material_name),
            quality: entry.ore_quality,
            isGem: isGemName(entry.material_name),
            extra: [entry.material_type, entry.location, entry.session_name, entry.notes]
              .filter(Boolean)
              .join(" "),
          },
          search,
        ));
    const filtered = runs
      .filter((run) => dateInRange(run.mined_at, dateFrom, dateTo))
      .map((run) => ({ run, lots: run.lots.filter(matches) }))
      .filter((item) => item.lots.length > 0);
    filtered.sort((a, b) => {
      const diff = new Date(a.run.mined_at).getTime() - new Date(b.run.mined_at).getTime();
      return sortDir === "asc" ? diff : -diff;
    });
    return filtered;
  }, [runs, bandFilter, unrefinedOnly, query, dateFrom, dateTo, sortDir]);

  const { roots: dateGroups, leafKind: groupBy } = useMemo(
    () => buildDateGroups(visible, sortDir),
    [visible, sortDir],
  );

  function confirmDelete(run: MiningRun) {
    setError(null);
    setPendingId(run.id);
    startTransition(async () => {
      const result = await deleteMiningRunAction(run.id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDeletingId(null);
      if (editingId === run.id) setEditingId(null);
      router.refresh();
    });
  }

  if (entries.length === 0) {
    return (
      <p className="empty-state">
        No entries yet. Use Add entry to record your first run.
      </p>
    );
  }

  function renderLot(lot: MiningEntry) {
    const form = classifyMaterialForm({
      name: lot.material_name,
      materialType: lot.material_type,
    });
    return (
      <li
        key={lot.id}
        className={`entry-lot ${bandTone(entryBand(lot))}`}
        data-testid="entry-lot"
        data-form={form}
        data-quality={lot.ore_quality ?? ""}
      >
        <span className={`form-badge form-badge-${form}`}>{formLabel(form)}</span>
        {lot.ore_quality != null ? (
          <BandBadge quality={lot.ore_quality} />
        ) : (
          <span
            className={`band-badge band-badge-legacy ${bandTone(0)}`}
            title="Logged as purity % before ore quality bands. Edit this entry to set the in-game quality."
          >
            Legacy
            <span className="band-badge-value">
              {lot.quality != null ? `${formatQty(lot.quality)}%` : "?"}
            </span>
          </span>
        )}
        <span className="entry-lot-qty">
          <strong>{formatQty(lot.quantity)}</strong> SCU
        </span>
        {form === "raw" ? (
          <RefineLotButton lot={lot} busy={refining.busy} onOpen={refining.open} />
        ) : (
          <RefineMeta lot={lot} />
        )}
      </li>
    );
  }

  function renderRun({ run, lots }: VisibleRun) {
    const materials = byMaterial(lots);
    const hidden = run.lots.length - lots.length;
    const refinable = lots.filter((lot) => canRefine(lot));
    const total = lots.reduce((sum, lot) => sum + lot.quantity, 0);
    const materialTitle =
      materials.length === 0
        ? "Mining entry"
        : materials.length <= 2
          ? materials.map((material) => material.name).join(", ")
          : `${materials[0].name} + ${materials.length - 1} more`;
    const dialogTitle = run.session_name ?? materialTitle;
    const deleting = deletingId === run.id;
    return (
      <article
        key={run.id}
        className="entry-row entry-run"
        data-testid="entry-run"
        data-run-id={run.id}
      >
        <div className="entry-main">
          <div className="entry-title-row">
            <div className="entry-head">
              <h3 className="entry-head-title">
                <span className="entry-head-materials">{materialTitle}</span>
                <span className="entry-head-scu" aria-label={`${formatQty(total)} SCU`}>
                  <strong>{formatQty(total)}</strong> SCU
                </span>
                <span className="entry-meta entry-head-date">{formatWhen(run.mined_at)}</span>
                {run.source === "picked_up" ? (
                  <span
                    className="source-tag"
                    title="Picked up rather than mined; picked up items have a quality of 0 or 500"
                  >
                    Picked up
                  </span>
                ) : null}
              </h3>
              {run.session_name || run.location || hidden > 0 || lots.length > 1 ? (
                <p className="entry-head-sub">
                  {run.session_name ? <span>{run.session_name}</span> : null}
                  {run.location ? (
                    <span>{run.session_name ? ` · ${run.location}` : run.location}</span>
                  ) : null}
                  {lots.length > 1 ? (
                    <span>
                      {run.session_name || run.location
                        ? ` · ${lots.length} lots`
                        : `${lots.length} lots`}
                    </span>
                  ) : null}
                  {hidden > 0 ? (
                    <span className="entry-hidden"> · {hidden} more hidden by filters</span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <div className="entry-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={refinable.length === 0 || refining.busy}
                data-testid={refinable.length > 1 ? "refine-all" : "refine-lot"}
                title={
                  refinable.length === 0
                    ? "Nothing unrefined to refine in this entry"
                    : refinable.length > 1
                      ? "Mark every unrefined lot shown here as refined"
                      : `Refine ${formatQty(refinable[0].quantity)} SCU of ${refinable[0].material_name}`
                }
                onClick={() => refining.open(refinable)}
              >
                {refinable.length > 1 ? `Refine (${refinable.length})` : "Refine"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                data-testid="entry-edit"
                onClick={() => setEditingId(run.id)}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn-danger"
                data-testid="entry-delete"
                disabled={pendingId === run.id}
                onClick={() => setDeletingId(run.id)}
              >
                Delete
              </button>
            </div>
          </div>
          {run.notes ? <p className="entry-notes">{run.notes}</p> : null}
          <ul className="entry-materials">
            {materials.map((material) => {
              const rarity = classifyMaterialRarity(material.name);
              return (
                <li key={material.key} className="entry-material">
                  <h4 className="entry-material-name">
                    {material.name}
                    {isGemName(material.name) ? (
                      <span className="stock-gem" role="img" aria-label="Gem">
                        ◆
                      </span>
                    ) : null}
                    <span className={`rarity-badge rarity-badge-${rarity}`}>
                      {rarityLabel(rarity)}
                    </span>
                  </h4>
                  <ul className="entry-lots" aria-label={`Lots of ${material.name}`}>
                    {material.lots.map(renderLot)}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
        {editingId === run.id ? (
          <div
            className="entry-dialog-backdrop"
            data-testid="entry-edit-dialog"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setEditingId(null);
            }}
          >
            <div
              className="entry-dialog entry-edit-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={`Edit ${dialogTitle}`}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="entry-dialog-head">
                <h3>Edit entry</h3>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Close"
                  onClick={() => setEditingId(null)}
                >
                  ×
                </button>
              </div>
              <MiningForm
                run={run}
                minables={minables}
                oreQuality={oreQuality}
                locations={locations}
                onDone={() => setEditingId(null)}
              />
            </div>
          </div>
        ) : null}
        {deleting ? (
          <div
            className="entry-dialog-backdrop"
            data-testid="entry-delete-dialog"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDeletingId(null);
            }}
          >
            <div
              className="entry-dialog entry-delete-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-label={`Delete ${dialogTitle}`}
              onMouseDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === "Escape") setDeletingId(null);
              }}
            >
              <div className="entry-dialog-head">
                <h3>Delete this entry?</h3>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Close"
                  onClick={() => setDeletingId(null)}
                >
                  ×
                </button>
              </div>
              <dl className="entry-delete-summary">
                <div>
                  <dt>Name</dt>
                  <dd>{dialogTitle}</dd>
                </div>
                <div>
                  <dt>When</dt>
                  <dd>{formatWhen(run.mined_at)}</dd>
                </div>
                {run.location ? (
                  <div>
                    <dt>Location</dt>
                    <dd>{run.location}</dd>
                  </div>
                ) : null}
                {run.source === "picked_up" ? (
                  <div>
                    <dt>Source</dt>
                    <dd>Picked up</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Contents</dt>
                  <dd>
                    {materials.length} {materials.length === 1 ? "material" : "materials"} ·{" "}
                    {run.lots.length} {run.lots.length === 1 ? "lot" : "lots"} ·{" "}
                    {formatQty(run.lots.reduce((sum, lot) => sum + lot.quantity, 0))} SCU
                  </dd>
                </div>
              </dl>
              <ul className="entry-delete-lots">
                {run.lots.map((lot) => (
                  <li key={lot.id}>
                    <span>{lot.material_name}</span>
                    <span className="entry-lot-qty">
                      {formatQty(lot.quantity)} SCU
                      {lot.ore_quality != null ? ` · Q${lot.ore_quality}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="entry-dialog-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setDeletingId(null)}
                  disabled={pendingId === run.id}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  data-testid="entry-delete-confirm"
                  disabled={pendingId === run.id}
                  onClick={() => confirmDelete(run)}
                >
                  {pendingId === run.id ? "Deleting…" : "Delete entry"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </article>
    );
  }

  function renderDateGroup(group: DateGroupNode) {
    const collapsed = collapsedGroups.has(group.key);
    const total = countRuns(group);
    const hasChildren = group.children.length > 0;
    return (
      <section
        key={group.key}
        className={`entry-date-group entry-date-group-${group.kind}`}
        data-testid="entry-date-group"
        data-group={group.key}
        data-group-kind={group.kind}
        data-collapsed={collapsed || undefined}
      >
        <h3 className="entry-date-group-title">
          <button
            type="button"
            className="entry-date-group-toggle"
            data-testid="entry-date-group-toggle"
            aria-expanded={!collapsed}
            onClick={() => toggleGroup(group.key)}
          >
            <span data-testid="entry-date-group-label">
              {group.label}
              <span className="form-section-count">{total}</span>
            </span>
          </button>
        </h3>
        {collapsed ? null : hasChildren ? (
          <div className="entry-date-group-children">
            {group.children.map((child) => renderDateGroup(child))}
          </div>
        ) : (
          group.rows.map(renderRun)
        )}
      </section>
    );
  }

  return (
    <div className="entry-list" data-testid="entry-list" data-group-by={groupBy}>
      <div className="band-filter-bar">
        <div className="band-filter-main">
          <BandRange
            counts={QUALITY_BANDS.map((band) => bandCounts.get(band.band) ?? 0)}
            low={bandFilter.low}
            high={bandFilter.high}
            active={!bandFilter.legacyOnly}
            summaryOverride={bandFilter.legacyOnly ? "Legacy %" : undefined}
            onChange={(low, high) => setBandFilter({ low, high, legacyOnly: false })}
          />
          {bandCounts.has(LEGACY_BAND) ? (
            <button
              type="button"
              aria-pressed={bandFilter.legacyOnly}
              className={`form-filter-btn band-filter-btn ${bandTone(0)}${
                bandFilter.legacyOnly ? " active" : ""
              }`}
              data-testid="band-legacy"
              onClick={() =>
                setBandFilter(
                  bandFilter.legacyOnly ? ALL_BANDS : { ...ALL_BANDS, legacyOnly: true },
                )
              }
            >
              Legacy % ({bandCounts.get(LEGACY_BAND)})
            </button>
          ) : null}
        </div>
        <div className="entry-toggles">
          <button
            type="button"
            className={unrefinedOnly ? "form-filter-btn active" : "form-filter-btn"}
            aria-pressed={unrefinedOnly}
            data-testid="unrefined-only"
            title="Show only unrefined lots, ready to mark refined"
            onClick={() => setUnrefinedOnly((on) => !on)}
          >
            Unrefined only ({unrefinedCount})
          </button>
          <div className="entry-date-filter" data-testid="entry-date-filter">
            <label className="md-date-field">
              <input
                type="date"
                data-testid="entry-date-from"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(event) => setDateFrom(event.target.value)}
                placeholder=" "
              />
              <span className="md-date-label">From</span>
            </label>
            <label className="md-date-field">
              <input
                type="date"
                data-testid="entry-date-to"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(event) => setDateTo(event.target.value)}
                placeholder=" "
              />
              <span className="md-date-label">To</span>
            </label>
            {dateFrom || dateTo ? (
              <button
                type="button"
                className="btn-ghost entry-date-clear"
                data-testid="entry-date-clear"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
          <div className="entry-sort stock-seg" role="group" aria-label="Sort entry list by date" data-testid="entry-sort">
            <button
              type="button"
              aria-pressed={sortDir === "desc"}
              aria-label="Newest first"
              data-testid="entry-sort-newest"
              className={sortDir === "desc" ? "stock-seg-btn active" : "stock-seg-btn"}
              title="Newest first"
              onClick={() => setSortDir("desc")}
            >
              <span aria-hidden="true">↓</span>
            </button>
            <button
              type="button"
              aria-pressed={sortDir === "asc"}
              aria-label="Oldest first"
              data-testid="entry-sort-oldest"
              className={sortDir === "asc" ? "stock-seg-btn active" : "stock-seg-btn"}
              title="Oldest first"
              onClick={() => setSortDir("asc")}
            >
              <span aria-hidden="true">↑</span>
            </button>
          </div>
        </div>
      </div>

      <RefineDialog refining={refining} />
      <RefineNoticeBar
        notice={refining.notice}
        busy={refining.busy}
        onUndo={refining.undo}
        onDismiss={refining.dismiss}
      />
      {error ? <p className="form-error">{error}</p> : null}

      {visible.length === 0 ? (
        <p className="empty-state">
          {query.trim()
            ? "No entries match the search."
            : dateFrom || dateTo
              ? "No entries in this date range."
              : unrefinedOnly
                ? "Nothing unrefined to show."
                : "No entries in this band range."}
        </p>
      ) : (
        dateGroups.map((group) => renderDateGroup(group))
      )}
    </div>
  );
}
