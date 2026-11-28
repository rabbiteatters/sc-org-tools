import type { MaterialForm } from "./material-form";

export type MinableMaterial = {
  id: string;
  name: string;
  code: string | null;
  category: string;
  /** UEX is_raw */
  isRaw: boolean;
  /** UEX is_pure */
  isPure: boolean;
  /** Ore vs refined form used across selector / inventory / summaries */
  form: MaterialForm;
  /** Suggested value for mining_entries.material_type */
  materialType: string;
};

export type MinablesSource = "live" | "cached" | "fallback";

export type MinablesPayload = {
  materials: MinableMaterial[];
  source: MinablesSource;
  provider: "uex";
  fetchedAt: string | null;
  statusMessage: string;
  count: number;
};
