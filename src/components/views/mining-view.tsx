import { InventoryPanel } from "@/components/inventory-panel";
import { MiningEntryList } from "@/components/mining-entry-list";
import { MiningForm } from "@/components/mining-form";
import { MiningStats } from "@/components/mining-stats";
import { MiningSummaries } from "@/components/mining-summaries";
import { MiningTabs } from "@/components/mining-tabs";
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
        description="Log each mining run with its in-game quality, quantity and location, then review the entry list and what the org has in storage."
      />

      <MiningStats entries={entries} inventory={inventory} />

      <MiningTabs
        add={
          <Panel
            headingId="add-run-heading"
            title="Add entry"
            narrow
            description="Pick the material and enter the in-game quality (0–1000). The game sorts quality into 8 bands, and each ore has its own value for every band."
          >
            <MiningForm
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </Panel>
        }
        list={
          <div className="page-grid page-grid-reverse">
            <div className="page-col">
              <Panel
                headingId="runs-heading"
                title="Entry list"
                description="Newest first. Edit or delete an entry to correct the record."
              >
                <MiningEntryList
                  entries={entries}
                  minables={minables}
                  oreQuality={oreQuality}
                  locations={locations}
                />
              </Panel>
            </div>
            <div className="page-col">
              <Panel
                headingId="summary-heading"
                title="Summary"
                description="Totals by material and quality band."
              >
                {byMaterial.length === 0 ? (
                  <p className="empty-state">
                    No summary yet. Add an entry to see totals by material and
                    quality band.
                  </p>
                ) : (
                  <MiningSummaries byMaterial={byMaterial} byBand={byBand} />
                )}
              </Panel>
            </div>
          </div>
        }
        storage={
          <Panel
            headingId="stock-heading"
            title="Storage"
            narrow
            description="Material on hand across the org, by quality band. Crafting uses this stock."
          >
            <InventoryPanel
              rows={inventory}
              stockByMaterial={stockByMaterial}
            />
          </Panel>
        }
      />

      <footer className="site-footer">
        Quality tables: SCMDB and Dumper&apos;s Repo game-data extracts.
      </footer>
    </div>
  );
}