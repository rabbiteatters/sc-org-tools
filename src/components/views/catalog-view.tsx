import Link from "next/link";
import { ScmdbBrowser } from "@/components/scmdb-browser";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
import type { InventoryRow } from "@/lib/inventory";
import type { Crewmate, CrewmateReputation } from "@/lib/faction-types";
import type { ScmdbCatalogPayload } from "@/lib/scmdb-types";
import { paths } from "@/lib/app-paths";

type CatalogViewProps = {
  catalog: ScmdbCatalogPayload;
  crewmates: Crewmate[];
  reputations: CrewmateReputation[];
  inventory: InventoryRow[];
  viewOrgSid?: string | null;
};

export function CatalogView({
  catalog,
  crewmates,
  reputations,
  inventory,
  viewOrgSid = null,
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
        title={<ViewScopeTitle title="Catalog" orgSid={viewOrgSid} />}
        description="Browse missions and blueprints and see who can run or craft them."
        actions={
          <>
            <a className="btn-primary" href="#browser">
              Browse catalog
            </a>
            <Link className="btn-secondary" href={paths.rep}>
              Open reputation
            </Link>
          </>
        }
      />

      <Panel
        id="browser"
        headingId="browser-heading"
        title="Catalog browser"
        description="Filter by system, type, tags, giver and rewards."
      >
        <ScmdbBrowser
          catalog={catalog}
          crewmates={crewmates}
          reputations={reputations}
          availableByMaterial={availableByMaterial}
        />
      </Panel>

      <p className="site-footer-attribution">
        Data: Star Citizen Wiki missions and blueprints, optionally enriched with
        public SCMDB dumps (CC BY-NC-ND 4.0, attributed, cached). Seed fallback
        matches the other catalogs. Nothing is published remotely.
      </p>
    </div>
  );
}