import { MiningSearchProvider } from "@/components/mining-search";
import { MiningEntryList } from "@/components/mining-entry-list";
import { DataSourceInfo } from "@/components/data-source-info";
import { MiningForm } from "@/components/mining-form";
import { StockDock } from "@/components/mining-stock-lists";
import { MiningTabs } from "@/components/mining-tabs";
import { RefineSettingsProvider } from "@/components/refine-lot";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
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
  /** Org base location, the default refinery for refining. */
  baseLocation: string | null;
  /** When set (org-prefixed route), new entries default to shared with this org. */
  viewOrgSid?: string | null;
};

export function MiningView({
  entries,
  inventory,
  minables,
  oreQuality,
  locations,
  baseLocation,
  viewOrgSid = null,
}: MiningViewProps) {
  return (
    <MiningSearchProvider>
    <RefineSettingsProvider baseLocation={baseLocation} minables={minables}>
    <div className="app-shell">
      <SiteNav active="mining" />

      <PageHeader
        title={<ViewScopeTitle title="Mining" orgSid={viewOrgSid} />}
        description="Log mining runs with several materials and qualities, mark ore refined and see org storage."
      />

      <StockDock
        minables={minables}
        inventory={inventory}
        entries={entries}
      />

      <MiningTabs
        add={
          <Panel
            headingId="add-run-heading"
            title="Add entry"
            actions={<DataSourceInfo minables={minables} oreQuality={oreQuality} />}
            actionsOnTitleRow
            description="One run, any number of materials. Add a lot per quality (0–1000) and mark each unrefined or refined."
          >
            <MiningForm
              minables={minables}
              oreQuality={oreQuality}
              locations={locations}
              selectedOrgSid={viewOrgSid}
            />
          </Panel>
        }
        list={
          <Panel
            headingId="runs-heading"
            title="Entry list"
            description="Newest first. Edit or delete to correct, and mark unrefined lots refined."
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
            <StoragePanel inventory={inventory} entries={entries} nameRaritySort />
          </Panel>
        }
      />

      <p className="site-footer-attribution">
        Quality tables: SCMDB and Dumper&apos;s Repo game-data extracts.
      </p>
    </div>
    </RefineSettingsProvider>
    </MiningSearchProvider>
  );
}