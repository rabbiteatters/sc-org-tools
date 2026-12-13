import { InventoryPanel } from "@/components/inventory-panel";
import { MiningEntryList } from "@/components/mining-entry-list";
import { MiningForm } from "@/components/mining-form";
import { MiningSummaries } from "@/components/mining-summaries";
import { SiteNav } from "@/components/site-nav";
import type { InventoryRow } from "@/lib/inventory";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import { stockByMaterialBand, summarizeByBand } from "@/lib/mining-bands";
import type { MaterialSummary, MiningEntry } from "@/lib/mining-types";
import type { OreQualityPayload } from "@/lib/ore-quality-types";

type MiningViewProps = {
  entries: MiningEntry[];
  byMaterial: MaterialSummary[];
  inventory: InventoryRow[];
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
};

export function MiningView({
  entries,
  byMaterial,
  inventory,
  minables,
  oreQuality,
  locations,
}: MiningViewProps) {
  const byBand = summarizeByBand(entries);
  const stockByMaterial = stockByMaterialBand(entries);
  return (
    <div className="app-shell app-shell-wide">
      <SiteNav active="mining" />

      <header className="hero hero-mining">
        <div className="hero-mining-text">
          <p className="eyebrow">Organization suite</p>
          <h1 className="brand">SC Org Tools</h1>
          <p className="hero-copy">
            Add each mining run with its in-game quality, quantity and location.
            Check totals by material and quality band, and see what the org has
            in stock.
          </p>
        </div>
        <div className="cta-row">
          <a className="btn-primary" href="#add-run">
            Add mining run
          </a>
          <a className="btn-ghost" href="#inventory">
            View inventory
          </a>
          <a className="btn-ghost" href="#runs">
            View mining runs
          </a>
        </div>
      </header>

      <div className="mining-layout">
        <section
          id="add-run"
          className="panel mining-add"
          aria-labelledby="add-run-heading"
        >
          <h2 id="add-run-heading">Add mining run</h2>
          <p className="panel-lead">
            Pick the material and enter the in-game quality (0–1000). The game
            sorts quality into 8 bands, and each ore has its own value for every
            band.
          </p>
          <MiningForm
            minables={minables}
            oreQuality={oreQuality}
            locations={locations}
          />
        </section>

        <section
          id="inventory"
          className="panel mining-inventory"
          aria-labelledby="stock-heading"
        >
          <h2 id="stock-heading">Inventory</h2>
          <p className="panel-lead">
            Material on hand across the org, by quality band. Crafts in
            Blueprints &amp; Wikelo use this stock.
          </p>
          <InventoryPanel rows={inventory} stockByMaterial={stockByMaterial} />
        </section>

        <div className="mining-main">
          <section
            id="summary"
            className="panel"
            aria-labelledby="summary-heading"
          >
            <h2 id="summary-heading">Summary</h2>
            <p className="panel-lead">
              Totals update as you add, edit or delete mining runs.
            </p>
            {byMaterial.length === 0 ? (
              <p className="empty-state">
                No summary yet. Add a mining run to see totals by material and
                quality band.
              </p>
            ) : (
              <MiningSummaries byMaterial={byMaterial} byBand={byBand} />
            )}
          </section>

          <section id="runs" className="panel" aria-labelledby="runs-heading">
            <h2 id="runs-heading">Mining runs</h2>
            <p className="panel-lead">
              Newest first. Edit or delete a run to correct the record.
            </p>
            <MiningEntryList
              entries={entries}
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </section>
        </div>
      </div>

      <footer className="site-footer">
        Quality tables: SCMDB and Dumper&apos;s Repo game-data extracts. Part of
        the SC Org Tools suite.
      </footer>
    </div>
  );
}
