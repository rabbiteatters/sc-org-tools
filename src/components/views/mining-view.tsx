import { InventoryPanel } from "@/components/inventory-panel";
import { MiningEntryList } from "@/components/mining-entry-list";
import { MiningForm } from "@/components/mining-form";
import { MiningSummaries } from "@/components/mining-summaries";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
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
    <div className="app-shell">
      <SiteNav active="mining" />

      <PageHeader
        title="Mining"
        description="Add each mining run with its in-game quality, quantity and location. Check totals by material and quality band, and see what the org has in stock."
        actions={
          <>
            <a className="btn-primary" href="#add-run">
              Add mining run
            </a>
            <a className="btn-secondary" href="#inventory">
              View inventory
            </a>
            <a className="btn-secondary" href="#runs">
              View mining runs
            </a>
          </>
        }
      />

      <div className="page-grid">
        <div className="page-col">
          <Panel
            id="add-run"
            headingId="add-run-heading"
            title="Add mining run"
            description="Pick the material and enter the in-game quality (0–1000). The game sorts quality into 8 bands, and each ore has its own value for every band."
          >
            <MiningForm
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </Panel>

          <Panel
            id="inventory"
            headingId="stock-heading"
            title="Inventory"
            description="Material on hand across the org, by quality band. Crafting uses this stock."
          >
            <InventoryPanel
              rows={inventory}
              stockByMaterial={stockByMaterial}
            />
          </Panel>
        </div>

        <div className="page-col">
          <Panel
            id="summary"
            headingId="summary-heading"
            title="Summary"
            description="Totals update as you add, edit or delete mining runs."
          >
            {byMaterial.length === 0 ? (
              <p className="empty-state">
                No summary yet. Add a mining run to see totals by material and
                quality band.
              </p>
            ) : (
              <MiningSummaries byMaterial={byMaterial} byBand={byBand} />
            )}
          </Panel>

          <Panel
            id="runs"
            headingId="runs-heading"
            title="Mining runs"
            description="Newest first. Edit or delete a run to correct the record."
          >
            <MiningEntryList
              entries={entries}
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </Panel>
        </div>
      </div>

      <footer className="site-footer">
        Quality tables: SCMDB and Dumper&apos;s Repo game-data extracts.
      </footer>
    </div>
  );
}