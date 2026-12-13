/**
 * Ore quality model (Star Citizen 4.8+).
 *
 * Every mined material has a quality value 0-1000. Since 4.8 the game rolls a
 * "raw" quality, then quantizes it into 8 bands that are shared by ALL
 * materials (0-399, 400-599, 600-699, 700-799, 800-899, 900-949, 950-998,
 * 999-1000). Each material then maps band N to its OWN fixed quality value
 * (e.g. Iron: 325, 521, 664, 710, 874, 907, 970, 1000), so that is the number
 * you see on the item in game. Band cut-offs are universal; the per-ore part
 * is the quality value each band resolves to.
 *
 * This module is client-safe (types + pure helpers only).
 */

export type QualityBand = {
  /** 1-based band number (1 = lowest). */
  band: number;
  /** Inclusive lower bound of the quality range that falls in this band. */
  min: number;
  /** Inclusive upper bound. */
  max: number;
};

export const QUALITY_MAX = 1000;

/** Universal band ranges (identical for every material in 4.8+ game data). */
export const QUALITY_BANDS: readonly QualityBand[] = [
  { band: 1, min: 0, max: 399 },
  { band: 2, min: 400, max: 599 },
  { band: 3, min: 600, max: 699 },
  { band: 4, min: 700, max: 799 },
  { band: 5, min: 800, max: 899 },
  { band: 6, min: 900, max: 949 },
  { band: 7, min: 950, max: 998 },
  { band: 8, min: 999, max: 1000 },
];

export const QUALITY_BAND_COUNT = QUALITY_BANDS.length;

export type OreQualityEntry = {
  /** Normalized lookup key (see oreKey). */
  key: string;
  name: string;
  /** Quality value for bands 1..8 (index 0 = band 1). */
  values: number[];
};

export type OreQualitySource = "live" | "cached" | "fallback";

export type OreQualityPayload = {
  ores: OreQualityEntry[];
  bands: QualityBand[];
  source: OreQualitySource;
  provider: "scmdb" | "dumpers-repo" | "bundled";
  /** e.g. 4.10.3-live.13220821 when the provider reports it. */
  gameVersion: string | null;
  fetchedAt: string | null;
  statusMessage: string;
  attribution: string;
  count: number;
};

const ALIASES: Record<string, string> = {
  aluminium: "aluminum",
  "pressurized ice": "ice",
  rawice: "ice",
  caranite: "carinite",
};

/** Normalize UEX / game names ("Iron (Ore)", "Aluminium") to a table key. */
export function oreKey(name: string): string {
  const base = name
    .trim()
    .replace(/\s*\(\s*(ore|raw|pure)\s*\)\s*$/i, "")
    .trim()
    .toLowerCase();
  return ALIASES[base] ?? base;
}

export function findOre(
  ores: readonly OreQualityEntry[],
  materialName: string,
): OreQualityEntry | null {
  const key = oreKey(materialName);
  if (!key) return null;
  return ores.find((ore) => ore.key === key) ?? null;
}

export function clampQuality(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(QUALITY_MAX, Math.max(0, Math.round(value)));
}

/** Band (1-8) for a quality value, using the universal cut-offs. */
export function bandForQuality(quality: number): QualityBand {
  const q = clampQuality(quality);
  return (
    QUALITY_BANDS.find((band) => q >= band.min && q <= band.max) ??
    QUALITY_BANDS[QUALITY_BANDS.length - 1]
  );
}

/** Band-resolved quality value for a given ore. */
export function oreValueForBand(
  ore: OreQualityEntry,
  band: number,
): number | null {
  return ore.values[band - 1] ?? null;
}

export type OreQualityMatch = {
  band: QualityBand;
  /** The ore's in-game value for that band, when the ore has a table. */
  oreValue: number | null;
  /** True when `quality` is exactly one of the ore's 8 in-game values. */
  exact: boolean;
};

/** Resolve a quality against an ore's own table (ore may be null). */
export function matchOreQuality(
  quality: number,
  ore: OreQualityEntry | null,
): OreQualityMatch {
  const q = clampQuality(quality);
  const band = bandForQuality(q);
  const oreValue = ore ? oreValueForBand(ore, band.band) : null;
  return { band, oreValue, exact: oreValue != null && oreValue === q };
}

export function formatBandRange(band: QualityBand): string {
  return `${band.min}–${band.max}`;
}

/** CSS class that sets the shared band colour (--b); band 0/unknown is neutral. */
export function bandTone(band: number | null | undefined): string {
  return band != null && band >= 1 && band <= QUALITY_BAND_COUNT
    ? `band-tone-${band}`
    : "band-tone-legacy";
}

/** Slider track: the 8 band colours at their real cut-offs. */
export function bandTrackGradient(): string {
  const stops = QUALITY_BANDS.map((band) => {
    const from = (band.min / QUALITY_MAX) * 100;
    const to = ((band.max + 1) / QUALITY_MAX) * 100;
    return `var(--band-${band.band}) ${from.toFixed(2)}% ${Math.min(to, 100).toFixed(2)}%`;
  });
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

export function bandLabel(band: number): string {
  return `B${band}`;
}

/** Validate a parsed table: 8 non-decreasing values in 0..1000 ending at 1000. */
export function isValidOreValues(values: unknown): values is number[] {
  if (!Array.isArray(values) || values.length !== QUALITY_BAND_COUNT) {
    return false;
  }
  let previous = -1;
  for (const value of values) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < previous ||
      value < 0 ||
      value > QUALITY_MAX
    ) {
      return false;
    }
    previous = value;
  }
  return values[QUALITY_BAND_COUNT - 1] === QUALITY_MAX;
}
