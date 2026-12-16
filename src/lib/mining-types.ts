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
  /** Discord id of the member who created the entry. Null = legacy open. */
  owner_discord_id?: string | null;
  /** private = owner only; shared = listed shared_org_sids. */
  visibility?: "private" | "shared";
  shared_org_sids?: string[] | null;
  mined_at: string;
  created_at: string;
  updated_at: string;
  /** Where the lot was refined. Set only on lots made by the Refine action. */
  refinery_location?: string | null;
  refine_method?: string | null;
  /** Yield fraction applied when refining (method base plus station bonus). */
  refine_yield?: number | null;
  /** Unrefined SCU that went into this refined lot. */
  refined_input_quantity?: number | null;
  refined_at?: string | null;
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
  visibility?: "private" | "shared";
  sharedOrgSids?: string[];
  ownerDiscordId?: string | null;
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

/** One lot to refine: how much of it (null = all) and where and how. */
export type RefineItem = {
  id: string;
  quantity: number | null;
  refineryLocation: string;
  method: string;
  /** Refined SCU typed in by the user; null/absent uses the suggested yield. */
  output?: number | null;
};

/** What it takes to put a refine back: lots keep their ids, so undo is exact. */
export type RefineUndo =
  | {
      kind: "convert";
      id: string;
      fromName: string;
      fromType: string | null;
      /** Unrefined quantity the lot had before the yield was applied. */
      fromQuantity: number;
    }
  | {
      kind: "split";
      sourceId: string;
      targetId: string;
      /** Refined quantity that was added to the target. */
      quantity: number;
      /** Unrefined quantity taken from the source. */
      inputQuantity: number;
    };

export type RefineResult =
  | {
      ok: true;
      undo: RefineUndo[];
      /** Refined SCU produced (after yield). */
      refined: number;
      message: string;
    }
  | { ok: false; error: string; undo?: RefineUndo[] };
