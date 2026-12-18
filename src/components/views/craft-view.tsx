import { BlueprintEditor } from "@/components/blueprint-editor";
import { CraftHistory } from "@/components/craft-history";
import { CraftPlanner } from "@/components/craft-planner";
import { InventoryPanel } from "@/components/inventory-panel";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
import type { Blueprint, CraftCompletion } from "@/lib/blueprint-types";
import type { CraftCatalogPayload } from "@/lib/craft-catalog-types";
import type { InventoryRow } from "@/lib/inventory";
import type { MinablesPayload } from "@/lib/minable-types";
import { stockByMaterialBand } from "@/lib/mining-bands";
import type { MiningEntry } from "@/lib/mining-types";

type CraftViewProps = {
  catalog: CraftCatalogPayload;
  inventory: InventoryRow[];
  crafts: CraftCompletion[];
  localBlueprints: Blueprint[];
  minables: MinablesPayload;
  entries: MiningEntry[];
  viewOrgSid?: string | null;
};

export function CraftView({
  catalog,
  inventory,
  crafts,
  localBlueprints,
  minables,
  entries,
  viewOrgSid = null,
}: CraftViewProps) {
  const stockByMaterial = stockByMaterialBand(entries);
  const availableByMaterial = Object.fromEntries(
    inventory.map((row) => [
      row.material_name.toLowerCase(),
      row.available_quantity,
    ]),
  );

  return (
    <div className="app-shell">
      <SiteNav active="craft" />

      <PageHeader
        title={<ViewScopeTitle title="Crafting" orgSid={viewOrgSid} />}
        description="Pick a recipe, set a quantity, then mark crafts complete to deduct materials."
        actions={
          <>
            <a className="btn-primary" href="#planner">
              Plan a craft
            </a>
            <a className="btn-secondary" href="#inventory">
              View inventory
            </a>
          </>
        }
      />

      <div className="page-grid">
        <div className="page-col">
          <Panel
            id="inventory"
            headingId="inv-heading"
            title="Inventory"
            description="Mined or picked up, minus materials used in crafts."
          >
            <InventoryPanel rows={inventory} stockByMaterial={stockByMaterial} />
          </Panel>
        </div>

        <div className="page-col">
          <Panel
            id="planner"
            headingId="plan-heading"
            title="Craft planner"
            description="Live Wiki recipes (blueprints, Wikelo turn-ins) plus local ones."
          >
            <CraftPlanner
              catalog={catalog}
              availableByMaterial={availableByMaterial}
              selectedOrgSid={viewOrgSid}
            />
          </Panel>

          <Panel
            headingId="history-heading"
            title="Completed crafts"
            description="Undoing a craft returns its materials."
          >
            <CraftHistory crafts={crafts} />
          </Panel>

          <Panel
            headingId="catalog-heading"
            title="Local recipes"
            description="Org recipes on top of the Wiki catalog."
          >
            <BlueprintEditor
              blueprints={localBlueprints}
              materials={minables.materials}
            />
          </Panel>
        </div>
      </div>

      <p className="site-footer-attribution">
        Inventory is shared with Mining. Data sources: UEX (minables) and Star
        Citizen Wiki (blueprints and Wikelo).
      </p>
    </div>
  );
}