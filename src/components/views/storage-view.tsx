"use client";

import { MiningSearchProvider, useMiningSearch } from "@/components/mining-search";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { StoragePanel } from "@/components/storage-panel";
import type { InventoryRow } from "@/lib/inventory";
import type { MiningEntry } from "@/lib/mining-types";

type StorageViewProps = {
  entries: MiningEntry[];
  inventory: InventoryRow[];
  /** Every material the org could stock (minables and blueprint ingredients). */
  catalogNames: string[];
};

const SEARCH_HINT =
  "Ranges: rare+ epic- (above / below) · rare++ epic-- (inclusive) · >900 <500 700-900 common-rare · b5+ b3-b6 · ore / gems · common + uncommon or common, uncommon = either · or / not: gems not common, epic or >900";

function StorageSearch() {
  const search = useMiningSearch();
  return (
    <div className="stock-searchbar storage-search-bar">
      <input
        type="search"
        className="stock-search"
        data-testid="storage-search"
        placeholder="Search storage: Quantainium, Legendary, rare+, >900…"
        title={SEARCH_HINT}
        aria-label="Filter storage"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={search?.query ?? ""}
        onChange={(event) => search?.setQuery(event.target.value)}
      />
    </div>
  );
}

export function StorageView({ entries, inventory, catalogNames }: StorageViewProps) {
  return (
    <MiningSearchProvider>
      <div className="app-shell">
        <SiteNav active="storage" />

        <PageHeader
          title="Org storage"
          description="Every material the org can mine or craft with, stocked or not. Click one for bands and entries."
        />

        <Panel headingId="org-storage-heading" title="All items">
          <StorageSearch />
          <StoragePanel
            inventory={inventory}
            entries={entries}
            catalogNames={catalogNames}
          />
        </Panel>

        <footer className="site-footer">
          Storage = logged minus used in crafts. Empty rows are materials with none in stock.
        </footer>
      </div>
    </MiningSearchProvider>
  );
}
