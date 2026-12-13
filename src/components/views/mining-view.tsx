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
    <div className="app-shell">
      <SiteNav active="mining" />

      <header className="hero">
        <p className="eyebrow">Organization suite</p>
        <h1 className="brand">SC Org Tools</h1>
        <p className="hero-copy">
          Log mined raw, refined, and gem materials with in-game quality,
          quantity, and session context — then read haul summaries by
          category, rarity, and quality band.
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
          Capture each rock or cargo pull. Quality is the in-game value
          (0–1000); the game sorts it into 8 bands, and each ore resolves every
          band to its own value. Materials come from UEX extractables, split
          into Raw, Refined, and Gems, with mining rarity tiers. Quality
          tables: SCMDB and Dumper&apos;s Repo game-data extracts. Location is
          a searchable list of Stanton, Pyro, and Nyx places (custom text still
          allowed).
        </p>
        <MiningForm
          minables={minables}
          oreQuality={oreQuality}
          locations={locations}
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
          <MiningSummaries byMaterial={byMaterial} byBand={byBand} />
        )}
      </section>

      <section className="panel" aria-labelledby="stock-heading">
        <h2 id="stock-heading">Org inventory</h2>
        <p className="panel-lead">
          Shared with Blueprints & Wikelo — crafts deduct from this stock.
        </p>
        <InventoryPanel rows={inventory} stockByMaterial={stockByMaterial} />
      </section>

      <section id="ledger" className="panel" aria-labelledby="ledger-heading">
        <h2 id="ledger-heading">Haul ledger</h2>
        <p className="panel-lead">
          Newest first. Edit or delete any entry to keep the org books clean.
        </p>
        <MiningEntryList
          entries={entries}
          minables={minables}
          oreQuality={oreQuality}
          locations={locations}
        />
      </section>

      <footer className="site-footer">
        First tool in the SC Org Tools suite — mining yield tracking.
      </footer>
    </div>
  );
}
