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

/**
 * One lot: a quantity of one material at one quality in one state (unrefined
 * or refined, told apart by the stored name/type). An entry (run/session) is
 * the set of lots sharing a run_id.
 */
export type MiningEntry = {
  id: string;
  /** Groups the lots of one entry. Null/absent on old rows: the lot is its own entry. */
  run_id?: string | null;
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
  /** Crewmate holding this haul; null when it sits with the org. */
  holder_id?: string | null;
  /** Holder offers it to other guild members. */
  shared?: boolean;
  mined_at: string;
  created_at: string;
  updated_at: string;
};

/** One lot of a run as submitted by the form. */
export type MiningLotInput = {
  /** Existing lot to keep (edit); omitted for a new lot. */
  id?: string;
  /** Stored name; the unrefined variant carries its "(Ore)" / "(Raw)" suffix. */
  materialName: string;
  materialType?: string;
  quantity: number;
  /** In-game ore quality 0-1000. */
  oreQuality: number;
};

/** A run/session with one or more lots; the fields besides `lots` are shared by all of them. */
export type MiningRunInput = {
  source?: MiningSource;
  location?: string;
  sessionName?: string;
  notes?: string;
  minedAt?: string;
  lots: MiningLotInput[];
};

/** A saved entry: its lots plus the fields they share. */
export type MiningRun = {
  id: string;
  lots: MiningEntry[];
  source: MiningSource;
  location: string | null;
  session_name: string | null;
  notes: string | null;
  mined_at: string;
};

/** What it takes to put a refine back: lots keep their ids, so undo is exact. */
export type RefineUndo =
  | {
      kind: "convert";
      id: string;
      fromName: string;
      fromType: string | null;
    }
  | {
      kind: "split";
      sourceId: string;
      targetId: string;
      quantity: number;
    };

export type RefineResult =
  | { ok: true; undo: RefineUndo[]; refined: number; message: string }
  | { ok: false; error: string; undo?: RefineUndo[] };
