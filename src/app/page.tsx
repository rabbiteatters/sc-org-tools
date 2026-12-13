import { InventoryPanel } from "@/components/inventory-panel";
import { MiningEntryList } from "@/components/mining-entry-list";
import { MiningForm } from "@/components/mining-form";
import { MiningSummaries } from "@/components/mining-summaries";
import { SiteNav } from "@/components/site-nav";
import { listInventory } from "@/lib/inventory";
import { getLocations } from "@/lib/locations";
import { getMinables } from "@/lib/minables";
import {
  listMiningEntries,
  summarizeByMaterial,
  summarizeByQuality,
} from "@/lib/mining";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [entries, byMaterial, byQuality, inventory, minables, locationsPayload] =
    await Promise.all([
      listMiningEntries(),
      summarizeByMaterial(),
      summarizeByQuality(),
      listInventory(),
      getMinables(),
      getLocations(),
    ]);

  return (
    <div className="app-shell">
      <SiteNav active="mining" />

      <header className="hero">
        <p className="eyebrow">Organization suite</p>
        <h1 className="brand">SC Org Tools</h1>
        <p className="hero-copy">
          Log mined raw, refined, and gem materials with purity, quantity, and
          session context — then read haul summaries by category, rarity, and
          quality band.
        </p>
        <div className="cta-row">
          <a className="btn-primary" href="#log-haul">
            Log a haul
          </a>
          <a className="btn-ghost" href="#ledger">
            View ledger
          </a>
        </div>
      </header>

      <section id="log-haul" className="panel" aria-labelledby="log-heading">
        <h2 id="log-heading">Mining log</h2>
        <p className="panel-lead">
          Capture each rock or cargo pull. Quality is purity percentage (0–100).
          Materials come from UEX extractables, split into Raw, Refined, and
          Gems, with mining rarity tiers. Location is a searchable list of Stanton,
          Pyro, and Nyx places (custom text still allowed).
        </p>
        <MiningForm
          minables={minables}
          locations={locationsPayload.locations}
        />
      </section>

      <section className="panel" aria-labelledby="summary-heading">
        <h2 id="summary-heading">Yield summary</h2>
        <p className="panel-lead">
          Totals refresh as you add, edit, or delete entries.
        </p>
        {byMaterial.length === 0 ? (
          <p className="empty-state">Summaries appear after your first haul.</p>
        ) : (
          <MiningSummaries byMaterial={byMaterial} byQuality={byQuality} />
        )}
      </section>

      <section className="panel" aria-labelledby="stock-heading">
        <h2 id="stock-heading">Org inventory</h2>
        <p className="panel-lead">
          Shared with Blueprints & Wikelo — crafts deduct from this stock.
        </p>
        <InventoryPanel rows={inventory} />
      </section>

      <section id="ledger" className="panel" aria-labelledby="ledger-heading">
        <h2 id="ledger-heading">Haul ledger</h2>
        <p className="panel-lead">
          Newest first. Edit or delete any entry to keep the org books clean.
        </p>
        <MiningEntryList
          entries={entries}
          minables={minables}
          locations={locationsPayload.locations}
        />
      </section>

      <footer className="site-footer">
        First tool in the SC Org Tools suite — mining yield tracking.
      </footer>
    </div>
  );
}
