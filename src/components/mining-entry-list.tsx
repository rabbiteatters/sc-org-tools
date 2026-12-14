"use client";

import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition } from "react";
import { deleteMiningEntryAction } from "@/app/actions";
import { MaterialBadges } from "@/components/form-split";
import { BandBadge, BandChip } from "@/components/quality-band";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import { entryBand, LEGACY_BAND } from "@/lib/mining-bands";
import type { MiningEntry } from "@/lib/mining-types";
import {
  QUALITY_BANDS,
  bandLabel,
  formatBandRange,
  type OreQualityPayload,
  bandTone,
} from "@/lib/ore-quality-types";
import { useMiningSearch } from "@/components/mining-search";
import { isGemName } from "@/lib/material-form";
import { classifyMaterialRarity } from "@/lib/material-rarity";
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
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

type BandFilter = "all" | number;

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
  const [bandFilter, setBandFilter] = useState<BandFilter>("all");
  const [groupByBand, setGroupByBand] = useState(false);
  const [, startTransition] = useTransition();

  const bandCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const entry of entries) {
      const band = entryBand(entry);
      counts.set(band, (counts.get(band) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  const query = useMiningSearch()?.query ?? "";
  const visible = useMemo(() => {
    const search = parseSearch(query);
    return entries.filter(
      (entry) =>
        (bandFilter === "all" || entryBand(entry) === bandFilter) &&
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
          )),
    );
  }, [entries, bandFilter, query]);

  const groups = useMemo(() => {
    if (!groupByBand) return null;
    const order = [...QUALITY_BANDS.map((b) => b.band).reverse(), LEGACY_BAND];
    return order
      .map((band) => ({
        band,
        rows: visible.filter((entry) => entryBand(entry) === band),
      }))
      .filter((group) => group.rows.length > 0);
  }, [groupByBand, visible]);

  function handleDelete(id: string) {
    if (!window.confirm("Delete this mining run?")) return;
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await deleteMiningEntryAction(id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (editingId === id) setEditingId(null);
      router.refresh();
    });
  }

  if (entries.length === 0) {
    return (
      <p className="empty-state">
        No mining runs yet. Use Add mining run to record your first one.
      </p>
    );
  }

  function renderEntry(entry: MiningEntry) {
    return (
      <article
        key={entry.id}
        className={`entry-row ${bandTone(entryBand(entry))}`}
      >
        {editingId === entry.id ? (
          <MiningForm
            entry={entry}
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
                  {entry.material_name}
                  <MaterialBadges
                    name={entry.material_name}
                    materialType={entry.material_type}
                  />
                  {entry.source === "picked_up" ? (
                    <span
                      className="source-tag"
                      title="Picked up rather than mined; picked up items have a quality of 0 or 500"
                    >
                      Picked up
                    </span>
                  ) : null}
                </h3>
                {entry.ore_quality != null ? (
                  <BandBadge quality={entry.ore_quality} />
                ) : (
                  <span
                    className={`band-badge band-badge-legacy ${bandTone(0)}`}
                    title="Logged as purity % before ore quality bands. Edit this run to set the in-game quality."
                  >
                    Legacy
                    <span className="band-badge-value">
                      {entry.quality != null ? `${formatQty(entry.quality)}%` : "?"}
                    </span>
                  </span>
                )}
              </div>
              <p className="entry-meta">
                <strong>{formatQty(entry.quantity)}</strong>
                {entry.material_type ? <> · {entry.material_type}</> : null}
                {entry.location ? <> · {entry.location}</> : null}
                {entry.session_name ? <> · {entry.session_name}</> : null}
              </p>
              {entry.notes ? <p className="entry-notes">{entry.notes}</p> : null}
              <p className="entry-time">{formatWhen(entry.mined_at)}</p>
            </div>
            <div className="entry-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditingId(entry.id)}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={pendingId === entry.id}
                onClick={() => handleDelete(entry.id)}
              >
                {pendingId === entry.id ? "Deleting…" : "Delete"}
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
        <div
          className="form-filter-row"
          role="tablist"
          aria-label="Filter ledger by quality band"
        >
          <button
            type="button"
            role="tab"
            aria-selected={bandFilter === "all"}
            className={
              bandFilter === "all" ? "form-filter-btn active" : "form-filter-btn"
            }
            onClick={() => setBandFilter("all")}
          >
            All runs ({entries.length})
          </button>
          {[...QUALITY_BANDS].reverse().map((band) => (
            <button
              key={band.band}
              type="button"
              role="tab"
              aria-selected={bandFilter === band.band}
              className={`form-filter-btn band-filter-btn ${bandTone(band.band)}${
                bandFilter === band.band ? " active" : ""
              }`}
              title={`Quality ${formatBandRange(band)}`}
              onClick={() => setBandFilter(band.band)}
            >
              {bandLabel(band.band)} ({bandCounts.get(band.band) ?? 0})
            </button>
          ))}
          {bandCounts.has(LEGACY_BAND) ? (
            <button
              type="button"
              role="tab"
              aria-selected={bandFilter === LEGACY_BAND}
              className={`form-filter-btn band-filter-btn ${bandTone(0)}${
                bandFilter === LEGACY_BAND ? " active" : ""
              }`}
              onClick={() => setBandFilter(LEGACY_BAND)}
            >
              Legacy % ({bandCounts.get(LEGACY_BAND)})
            </button>
          ) : null}
        </div>
        <label className="band-group-toggle">
          <input
            type="checkbox"
            checked={groupByBand}
            onChange={(event) => setGroupByBand(event.target.checked)}
          />
          Group by band
        </label>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      {visible.length === 0 ? (
        <p className="empty-state">
          {query.trim() ? "No mining runs match the search." : "No mining runs in this band."}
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
                  ? "older runs logged as purity %"
                  : `quality ${formatBandRange(QUALITY_BANDS[group.band - 1])}`}
              </span>
              <span className="form-section-count">{group.rows.length}</span>
            </h3>
            {group.rows.map(renderEntry)}
          </section>
        ))
      ) : (
        visible.map(renderEntry)
      )}
    </div>
  );
}
