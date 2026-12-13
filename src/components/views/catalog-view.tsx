import Link from "next/link";
import { ScmdbBrowser } from "@/components/scmdb-browser";
import { SiteNav } from "@/components/site-nav";
import type { InventoryRow } from "@/lib/inventory";
import type { Crewmate, CrewmateReputation } from "@/lib/faction-types";
import type { ScmdbCatalogPayload } from "@/lib/scmdb-types";

type CatalogViewProps = {
  catalog: ScmdbCatalogPayload;
  crewmates: Crewmate[];
  reputations: CrewmateReputation[];
  inventory: InventoryRow[];
};

export function CatalogView({
  catalog,
  crewmates,
  reputations,
  inventory,
}: CatalogViewProps) {
  const availableByMaterial = Object.fromEntries(
    inventory.map((row) => [
      row.material_name.toLowerCase(),
      row.available_quantity,
    ]),
  );

  return (
    <div className="app-shell">
      <SiteNav active="catalog" />

      <header className="hero hero-compact">
        <p className="eyebrow">Organization suite</p>
        <h1 className="brand">Missions & blueprints</h1>
        <p className="hero-copy">
          SCMDB-style mission browse — merged titles, system/type/tag chips,
          reward + XP, blueprint badges — plus our org edge: which crewmates
          can run or craft from shared `/rep` and inventory.
        </p>
        <div className="cta-row">
          <a className="btn-primary" href="#browser">
            Browse catalog
          </a>
          <Link className="btn-ghost" href="/rep">
            Open faction rep
          </Link>
        </div>
      </header>

      <section id="browser" className="panel" aria-labelledby="browser-heading">
        <h2 id="browser-heading">Catalog browser</h2>
        <p className="panel-lead">
          Filter by system, type, tags, giver, and blueprint rewards. Mission
          selection uses the shared `/rep` ledger; blueprint materials use the
          same inventory math as `/craft`.
        </p>
        <ScmdbBrowser
          catalog={catalog}
          crewmates={crewmates}
          reputations={reputations}
          availableByMaterial={availableByMaterial}
        />
      </section>

      <footer className="site-footer">
        Data: Star Citizen Wiki `/api/missions` + `/api/blueprints`, optionally
        enriched with public SCMDB dumps (CC BY-NC-ND 4.0, attributed, cached).
        Cache and seed fallback match other catalogs. No remote publish from
        this tool.
      </footer>
    </div>
  );
}
