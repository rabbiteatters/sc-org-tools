export type MinableMaterial = {
  id: string;
  name: string;
  code: string | null;
  category: string;
  isRaw: boolean;
  isPure: boolean;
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
