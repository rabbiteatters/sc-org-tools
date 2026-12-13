import Link from "next/link";
import { ScmdbBrowser } from "@/components/scmdb-browser";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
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

      <PageHeader
        title="Catalog"
        description="Browse missions and blueprints, then see which crewmates can run or craft them from the shared reputation ledger and inventory."
        actions={
          <>
            <a className="btn-primary" href="#browser">
              Browse catalog
            </a>
            <Link className="btn-secondary" href="/rep">
              Open reputation
            </Link>
          </>
        }
      />

      <Panel
        id="browser"
        headingId="browser-heading"
        title="Catalog browser"
        description="Filter by system, type, tags, giver and blueprint rewards. Crew scoring uses the Reputation ledger; blueprint materials use the same inventory math as Crafting."
      >
        <ScmdbBrowser
          catalog={catalog}
          crewmates={crewmates}
          reputations={reputations}
          availableByMaterial={availableByMaterial}
        />
      </Panel>

      <footer className="site-footer">
        Data: Star Citizen Wiki missions and blueprints, optionally enriched with
        public SCMDB dumps (CC BY-NC-ND 4.0, attributed, cached). Seed fallback
        matches the other catalogs. Nothing is published remotely.
      </footer>
    </div>
  );
}