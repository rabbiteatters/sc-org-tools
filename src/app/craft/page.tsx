import { BlueprintEditor } from "@/components/blueprint-editor";
import { CraftHistory } from "@/components/craft-history";
import { CraftPlanner } from "@/components/craft-planner";
import { InventoryPanel } from "@/components/inventory-panel";
import { SiteNav } from "@/components/site-nav";
import { listBlueprints, listCraftCompletions } from "@/lib/blueprints";
import { listInventory } from "@/lib/inventory";

export const dynamic = "force-dynamic";

export default async function CraftPage() {
  const [blueprints, inventory, crafts] = await Promise.all([
    listBlueprints(),
    listInventory(),
    listCraftCompletions(),
  ]);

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
          Available stock is mined hauls minus materials spent on completed
          crafts.
        </p>
        <InventoryPanel rows={inventory} />
      </section>

      <section id="planner" className="panel" aria-labelledby="plan-heading">
        <h2 id="plan-heading">Craft planner</h2>
        <p className="panel-lead">
          Seed recipes are editable stand-ins — verify live patch costs before a
          big farm.
        </p>
        <CraftPlanner
          blueprints={blueprints}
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
        <h2 id="catalog-heading">Blueprint catalog</h2>
        <p className="panel-lead">
          Add or remove blueprints and Wikelo missions. Seeded entries can be
          deleted if your org uses different recipes.
        </p>
        <BlueprintEditor blueprints={blueprints} />
      </section>

      <footer className="site-footer">
        Inventory is shared with the mining tracker.
      </footer>
    </div>
  );
}
