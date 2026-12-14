import { MiningSearchProvider } from "@/components/mining-search";
import { MiningEntryList } from "@/components/mining-entry-list";
import { MiningForm } from "@/components/mining-form";
import { StockDock } from "@/components/mining-stock-lists";
import { MiningTabs } from "@/components/mining-tabs";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { StoragePanel } from "@/components/storage-panel";
import type { InventoryRow } from "@/lib/inventory";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";
import type { OreQualityPayload } from "@/lib/ore-quality-types";

type MiningViewProps = {
  entries: MiningEntry[];
  inventory: InventoryRow[];
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
  craftMaterials?: string[];
};

export function MiningView({
  entries,
  inventory,
  minables,
  oreQuality,
  locations,
  craftMaterials,
}: MiningViewProps) {
  return (
    <MiningSearchProvider>
    <div className="app-shell">
      <SiteNav active="mining" />

      <PageHeader
        title="Mining"
        description="Log mining runs, review entries and see org storage."
      />

      <StockDock
        minables={minables}
        inventory={inventory}
        entries={entries}
        craftMaterials={craftMaterials}
      />

      <MiningTabs
        add={
          <Panel
            headingId="add-run-heading"
            title="Add entry"
            narrow
            description="Pick a material and enter its in-game quality (0–1000)."
          >
            <MiningForm
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </Panel>
        }
        list={
          <Panel
            headingId="runs-heading"
            title="Entry list"
            description="Newest first. Edit or delete to correct."
          >
            <MiningEntryList
              entries={entries}
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
            />
          </Panel>
        }
        storage={
          <Panel
            headingId="stock-heading"
            title="Storage"
            description="Org stock by material. Click one for bands and entries."
          >
            <StoragePanel inventory={inventory} entries={entries} />
          </Panel>
        }
      />

      <footer className="site-footer">
        Quality tables: SCMDB and Dumper&apos;s Repo game-data extracts.
      </footer>
    </div>
    </MiningSearchProvider>
  );
}