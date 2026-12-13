import { BlueprintEditor } from "@/components/blueprint-editor";
import { CraftHistory } from "@/components/craft-history";
import { CraftPlanner } from "@/components/craft-planner";
import { InventoryPanel } from "@/components/inventory-panel";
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

      <header className="hero hero-compact">
        <p className="eyebrow">Organization suite</p>
        <h1 className="brand">Blueprints & Wikelo</h1>
        <p className="hero-copy">
          Pick a blueprint or Wikelo mission, set a quantity, see what the org
          hold already covers, then mark crafts complete to deduct materials.
        </p>
        <div className="cta-row">
          <a className="btn-primary" href="#planner">
            Plan a craft
          </a>
          <a className="btn-ghost" href="#inventory">
            Check inventory
          </a>
        </div>
      </header>

      <section id="inventory" className="panel" aria-labelledby="inv-heading">
        <h2 id="inv-heading">Shared inventory</h2>
        <p className="panel-lead">
          Available stock is mining runs (mined or picked up) minus materials spent on completed
          crafts.
        </p>
        <InventoryPanel rows={inventory} stockByMaterial={stockByMaterial} />
      </section>

      <section id="planner" className="panel" aria-labelledby="plan-heading">
        <h2 id="plan-heading">Craft planner</h2>
        <p className="panel-lead">
          Live recipes from Star Citizen Wiki (crafting blueprints + Wikelo
          mission turn-ins). Local customs still merge in.
        </p>
        <CraftPlanner
          catalog={catalog}
          availableByMaterial={availableByMaterial}
        />
      </section>

      <section className="panel" aria-labelledby="history-heading">
        <h2 id="history-heading">Completed crafts</h2>
        <p className="panel-lead">
          Undoing a craft returns its materials to available inventory.
        </p>
        <CraftHistory crafts={crafts} />
      </section>

      <section className="panel" aria-labelledby="catalog-heading">
        <h2 id="catalog-heading">Local custom recipes</h2>
        <p className="panel-lead">
          Add org-specific recipes on top of the Wiki catalog. Seed rows remain
          as offline fallback only.
        </p>
        <BlueprintEditor
          blueprints={localBlueprints}
          materials={minables.materials}
        />
      </section>

      <footer className="site-footer">
        Inventory is shared with the mining tracker. Data sources: UEX
        (minables) + Star Citizen Wiki (blueprints & Wikelo).
      </footer>
    </div>
  );
}
