import type { Blueprint } from "./blueprint-types";

export type CatalogSource = "live" | "cached" | "fallback";

export type CraftCatalogPayload = {
  recipes: Blueprint[];
  source: CatalogSource;
  /** Documented upstream providers for this catalog. */
  providers: {
    blueprints: "star-citizen-wiki";
    wikelo: "star-citizen-wiki";
  };
  fetchedAt: string | null;
  statusMessage: string;
  counts: {
    blueprints: number;
    wikelo: number;
    local: number;
    total: number;
  };
};
