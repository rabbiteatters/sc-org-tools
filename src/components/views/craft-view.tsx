import { BlueprintEditor } from "@/components/blueprint-editor";
import { CraftHistory } from "@/components/craft-history";
import { CraftPlanner } from "@/components/craft-planner";
import { InventoryPanel } from "@/components/inventory-panel";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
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
};

export function CraftView({
  catalog,
  inventory,
  crafts,
  localBlueprints,
  minables,
  entries,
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
        title="Crafting"
        description="Pick a blueprint or Wikelo mission, set a quantity, see what org stock already covers, then mark crafts complete to deduct materials."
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
            description="Mining runs (mined or picked up) minus materials spent on completed crafts."
          >
            <InventoryPanel rows={inventory} stockByMaterial={stockByMaterial} />
          </Panel>
        </div>

        <div className="page-col">
          <Panel
            id="planner"
            headingId="plan-heading"
            title="Craft planner"
            description="Live recipes from Star Citizen Wiki (crafting blueprints and Wikelo mission turn-ins). Local recipes merge in."
          >
            <CraftPlanner
              catalog={catalog}
              availableByMaterial={availableByMaterial}
            />
          </Panel>

          <Panel
            headingId="history-heading"
            title="Completed crafts"
            description="Undoing a craft returns its materials to inventory."
          >
            <CraftHistory crafts={crafts} />
          </Panel>

          <Panel
            headingId="catalog-heading"
            title="Local recipes"
            description="Add org-specific recipes on top of the Wiki catalog. Seed rows remain as offline fallback only."
          >
            <BlueprintEditor
              blueprints={localBlueprints}
              materials={minables.materials}
            />
          </Panel>
        </div>
      </div>

      <footer className="site-footer">
        Inventory is shared with Mining. Data sources: UEX (minables) and Star
        Citizen Wiki (blueprints and Wikelo).
      </footer>
    </div>
  );
}