"use client";

import "./mining-runs.css";
import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition } from "react";
import { deleteMiningRunAction } from "@/app/actions";
import { BandRange } from "@/components/band-range";
import { BandBadge, BandChip } from "@/components/quality-band";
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
  formatBandRange,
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
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bandFilter, setBandFilter] = useState<BandFilter>(ALL_BANDS);
  const [groupByBand, setGroupByBand] = useState(false);
  const [unrefinedOnly, setUnrefinedOnly] = useState(false);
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
    return runs
      .map((run) => ({ run, lots: run.lots.filter(matches) }))
      .filter((item) => item.lots.length > 0);
  }, [runs, bandFilter, unrefinedOnly, query]);

  const groups = useMemo(() => {
    if (!groupByBand || editingId) return null;
    const order = [...QUALITY_BANDS.map((b) => b.band).reverse(), LEGACY_BAND];
    return order
      .map((band) => ({
        band,
        rows: visible
          .map(({ run, lots }) => ({
            run,
            lots: lots.filter((lot) => entryBand(lot) === band),
          }))
          .filter((item) => item.lots.length > 0),
      }))
      .filter((group) => group.rows.length > 0);
  }, [groupByBand, editingId, visible]);

  function handleDelete(run: MiningRun) {
    const lots = run.lots.length;
    if (
      !window.confirm(
        lots > 1 ? `Delete this entry and its ${lots} lots?` : "Delete this entry?",
      )
    ) {
      return;
    }
    setError(null);
    setPendingId(run.id);
    startTransition(async () => {
      const result = await deleteMiningRunAction(run.id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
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
    const title = run.session_name ?? run.location ?? "Mining entry";
    return (
      <article
        key={run.id}
        className="entry-row entry-run"
        data-testid="entry-run"
        data-run-id={run.id}
      >
        {editingId === run.id ? (
          <MiningForm
            run={run}
            minables={minables}
            oreQuality={oreQuality}
            locations={locations}
            onDone={() => setEditingId(null)}
          />
        ) : (
          <>
            <div className="entry-main">
              <div className="entry-title-row">
                <h3>
                  {title}
                  {run.source === "picked_up" ? (
                    <span
                      className="source-tag"
                      title="Picked up rather than mined; picked up items have a quality of 0 or 500"
                    >
                      Picked up
                    </span>
                  ) : null}
                </h3>
                <span className="entry-run-total">
                  {materials.length} {materials.length === 1 ? "material" : "materials"} ·{" "}
                  {lots.length} {lots.length === 1 ? "lot" : "lots"} ·{" "}
                  <strong>{formatQty(total)}</strong> SCU
                </span>
              </div>
              <p className="entry-meta">
                {formatWhen(run.mined_at)}
                {run.location && run.session_name ? <> · {run.location}</> : null}
                {hidden > 0 ? (
                  <span className="entry-hidden"> · {hidden} more hidden by filters</span>
                ) : null}
              </p>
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
            <div className="entry-actions">
              {refinable.length > 1 ? (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={refining.busy}
                  data-testid="refine-all"
                  title="Mark every unrefined lot shown here as refined"
                  onClick={() => refining.open(refinable)}
                >
                  Refine all ({refinable.length})
                </button>
              ) : null}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditingId(run.id)}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={pendingId === run.id}
                onClick={() => handleDelete(run)}
              >
                {pendingId === run.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </>
        )}
      </article>
    );
  }

  return (
    <div className="entry-list">
      <div className="band-filter-bar">
        <div className="band-filter-main">
          <button
            type="button"
            className={
              bandFilterIsAll(bandFilter) ? "form-filter-btn active" : "form-filter-btn"
            }
            aria-pressed={bandFilterIsAll(bandFilter)}
            data-testid="band-all"
            title="Clear the band filter (B1 to B8)"
            onClick={() => setBandFilter(ALL_BANDS)}
          >
            All entries ({runs.length})
          </button>
          <BandRange
            counts={QUALITY_BANDS.map((band) => bandCounts.get(band.band) ?? 0)}
            low={bandFilter.low}
            high={bandFilter.high}
            active={!bandFilter.legacyOnly}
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
          <label className="band-group-toggle">
            <input
              type="checkbox"
              checked={groupByBand}
              onChange={(event) => setGroupByBand(event.target.checked)}
            />
            Group by band
          </label>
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
            : unrefinedOnly
              ? "Nothing unrefined to show."
              : "No entries in this band range."}
        </p>
      ) : groups ? (
        groups.map((group) => (
          <section
            key={group.band}
            className={`band-group ${bandTone(group.band)}`}
          >
            <h3 className="band-group-title">
              <BandChip band={group.band} />
              <span className="band-group-range">
                {group.band === LEGACY_BAND
                  ? "older entries logged as purity %"
                  : `quality ${formatBandRange(QUALITY_BANDS[group.band - 1])}`}
              </span>
              <span className="form-section-count">
                {group.rows.reduce((sum, row) => sum + row.lots.length, 0)}
              </span>
            </h3>
            {group.rows.map(renderRun)}
          </section>
        ))
      ) : (
        visible.map(renderRun)
      )}
    </div>
  );
}
