import type { MaterialForm } from "./material-form";
import type { RefineryBonuses } from "./refinery-bonuses";
import type { MaterialRarity } from "./material-rarity";

export type MinableMaterial = {
  id: string;
  name: string;
  code: string | null;
  category: string;
  /** UEX is_raw */
  isRaw: boolean;
  /** UEX is_pure */
  isPure: boolean;
  /** Unrefined (raw) / refined state used across selector / inventory / summaries */
  form: MaterialForm;
  /** SC mining rarity tier (UEX has no rarity field) */
  rarity: MaterialRarity;
  /** Suggested value for mining_entries.material_type */
  materialType: string;
  /** UEX average sell price in aUEC per SCU (refined materials only); absent when unknown. */
  priceSell?: number | null;
};

export type MinablesSource = "live" | "cached" | "fallback";

export type MinablesPayload = {
  materials: MinableMaterial[];
  source: MinablesSource;
  provider: "uex";
  fetchedAt: string | null;
  statusMessage: string;
  count: number;
  /** UEX refinery yield bonuses (percent) by refinery then material; the bundled snapshot when absent. */
  refineryBonuses?: RefineryBonuses;
};
