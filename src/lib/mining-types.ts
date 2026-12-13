export type MiningSource = "mined" | "picked_up";

export const MINING_SOURCES: { value: MiningSource; label: string }[] = [
  { value: "mined", label: "Mined" },
  { value: "picked_up", label: "Picked up" },
];

/** Fixed qualities picked-up (looted) items can carry. */
export const PICKED_UP_QUALITIES = [0, 500] as const;

export function isPickedUpQuality(value: number): boolean {
  return (PICKED_UP_QUALITIES as readonly number[]).includes(value);
}

export type MiningEntry = {
  id: string;
  material_name: string;
  material_type: string | null;
  quantity: number;
  /** In-game ore quality 0-1000. Null for legacy entries logged as purity %. */
  ore_quality: number | null;
  /** Mined from a rock, or picked up (looted) at a fixed quality of 0 or 500. */
  source: MiningSource;
  /** Legacy purity % (0-100). Kept readable; null for new entries. */
  quality: number | null;
  location: string | null;
  session_name: string | null;
  notes: string | null;
  mined_at: string;
  created_at: string;
  updated_at: string;
};

export type MaterialSummary = {
  material_name: string;
  entry_count: number;
  total_quantity: number;
  /** Quality stats cover entries with an ore quality (0-1000); null if none. */
  avg_quality: number | null;
  min_quality: number | null;
  max_quality: number | null;
  /** Entries still on the legacy purity % scale. */
  legacy_count: number;
  /** Entries that were picked up rather than mined. */
  picked_up_count: number;
};

/** Haul totals for one quality band (band 0 = legacy purity %, no band). */
export type QualityBandSummary = {
  band: number;
  entry_count: number;
  total_quantity: number;
  /** Part of `total_quantity` that was picked up rather than mined. */
  picked_up_quantity: number;
};

export type MiningInput = {
  materialName: string;
  materialType?: string;
  quantity: number;
  /** In-game ore quality 0-1000. */
  oreQuality: number;
  source?: MiningSource;
  location?: string;
  sessionName?: string;
  notes?: string;
  minedAt?: string;
};
