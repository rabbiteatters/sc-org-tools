import type { Blueprint, CraftCompletion } from "@/lib/blueprint-types";
import type { Crewmate } from "@/lib/faction-types";
import type { MiningEntry } from "@/lib/mining-types";
import type { StockItem } from "@/lib/stock-types";

export type PreviewUsage = {
  id: string;
  craft_id: string;
  material_name: string;
  quantity_used: number;
};

export type PreviewReputation = {
  id: string;
  crewmate_id: string;
  faction_id: string;
  faction_name: string;
  rep_value: number;
  standing_label: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type PreviewSettings = {
  /** Org base location, the default refinery for refining. */
  baseLocation: string | null;
};

export type PreviewState = {
  version: 1;
  mining: MiningEntry[];
  /** Local custom recipes only; Wiki recipes come from the snapshot. */
  blueprints: Blueprint[];
  crafts: CraftCompletion[];
  usage: PreviewUsage[];
  /** Loot, crafted outputs and hand-counted stock held by crewmates. */
  stock: StockItem[];
  crewmates: Crewmate[];
  reputations: PreviewReputation[];
  settings: PreviewSettings;
};
