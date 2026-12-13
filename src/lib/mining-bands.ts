import type { MiningEntry, QualityBandSummary } from "./mining-types";
import { QUALITY_BANDS, bandForQuality } from "./ore-quality-types";

/** Band 0 is the pseudo-band for legacy purity % entries (no 0-1000 quality). */
export const LEGACY_BAND = 0;

export function entryBand(entry: Pick<MiningEntry, "ore_quality">): number {
  return entry.ore_quality == null
    ? LEGACY_BAND
    : bandForQuality(entry.ore_quality).band;
}

/** Totals per quality band, highest band first, legacy entries last. */
export function summarizeByBand(
  entries: Pick<MiningEntry, "ore_quality" | "quantity" | "source">[],
): QualityBandSummary[] {
  const rows = new Map<number, QualityBandSummary>();
  for (const entry of entries) {
    const band = entryBand(entry);
    const row = rows.get(band) ?? {
      band,
      entry_count: 0,
      total_quantity: 0,
      picked_up_quantity: 0,
    };
    row.entry_count += 1;
    row.total_quantity += entry.quantity;
    if (entry.source === "picked_up") row.picked_up_quantity += entry.quantity;
    rows.set(band, row);
  }
  const ordered = [...QUALITY_BANDS]
    .reverse()
    .map((band) => rows.get(band.band))
    .filter((row): row is QualityBandSummary => row !== undefined);
  const legacy = rows.get(LEGACY_BAND);
  return legacy ? [...ordered, legacy] : ordered;
}

export type MaterialQualityStock = {
  band: number;
  /** Exact in-game quality values logged in this band, ascending. */
  qualities: number[];
  quantity: number;
  /** Part of `quantity` that was picked up rather than mined. */
  pickedUpQuantity: number;
};

/** Mined and picked-up quantity per quality band for each material (keyed by lowercase name). */
export function stockByMaterialBand(
  entries: Pick<
    MiningEntry,
    "material_name" | "ore_quality" | "quantity" | "source"
  >[],
): Record<string, MaterialQualityStock[]> {
  const byMaterial = new Map<string, Map<number, MaterialQualityStock>>();
  for (const entry of entries) {
    const key = entry.material_name.toLowerCase();
    const bands = byMaterial.get(key) ?? new Map<number, MaterialQualityStock>();
    const band = entryBand(entry);
    const row = bands.get(band) ?? {
      band,
      qualities: [],
      quantity: 0,
      pickedUpQuantity: 0,
    };
    row.quantity += entry.quantity;
    if (entry.source === "picked_up") row.pickedUpQuantity += entry.quantity;
    if (
      entry.ore_quality != null &&
      !row.qualities.includes(entry.ore_quality)
    ) {
      row.qualities.push(entry.ore_quality);
    }
    bands.set(band, row);
    byMaterial.set(key, bands);
  }
  const result: Record<string, MaterialQualityStock[]> = {};
  for (const [key, bands] of byMaterial) {
    result[key] = [...bands.values()]
      .map((row) => ({ ...row, qualities: [...row.qualities].sort((a, b) => a - b) }))
      .sort((a, b) => b.band - a.band);
  }
  return result;
}
