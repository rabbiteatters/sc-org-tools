import { RepCrewmateForm } from "@/components/rep-crewmate-form";
import { RepCrewmateList } from "@/components/rep-crewmate-list";
import { RepLedger } from "@/components/rep-ledger";
import { RepQuery } from "@/components/rep-query";
import { RepUpdateForm } from "@/components/rep-update-form";
import { SiteNav } from "@/components/site-nav";
import { getFactionCatalog } from "@/lib/faction-catalog";
import { listCrewmates, listReputations } from "@/lib/reputations";

export const dynamic = "force-dynamic";

export default async function RepPage() {
  const [catalog, crewmates, reputations] = await Promise.all([
    getFactionCatalog(),
    listCrewmates(),
    listReputations(),
  ]);

  return (
    <div className="app-shell">
      <SiteNav active="rep" />

      <header className="hero hero-compact">
        <p className="eyebrow">Organization suite</p>
        <h1 className="brand">Faction reputation</h1>
        <p className="hero-copy">
          Shared org ledger of crewmate standings — anyone can add, update, and
          query who can run which mission kinds.
        </p>
        <div className="cta-row">
          <a className="btn-primary" href="#update-rep">
            Log reputation
          </a>
          <a className="btn-ghost" href="#who-can-run">
            Who can run…?
          </a>
        </div>
      </header>

      <section id="roster" className="panel" aria-labelledby="roster-heading">
        <h2 id="roster-heading">Crewmates</h2>
        <p className="panel-lead">
          Org members on the shared roster. Adding a name is enough to start
          tracking faction rep.
        </p>
        <RepCrewmateForm />
        <div style={{ marginTop: "1.25rem" }}>
          <RepCrewmateList crewmates={crewmates} />
        </div>
      </section>

      <section
        id="update-rep"
        className="panel"
        aria-labelledby="update-heading"
      >
        <h2 id="update-heading">Update reputation</h2>
        <p className="panel-lead">
          Record a crewmate&apos;s rep value with a faction. Standing labels
          resolve from the wiki reputation ladder when available.
        </p>
        <RepUpdateForm crewmates={crewmates} catalog={catalog} />
      </section>

      <section
        id="who-can-run"
        className="panel"
        aria-labelledby="query-heading"
      >
        <h2 id="query-heading">Who can run…?</h2>
        <p className="panel-lead">
          Filter by faction, mission type/kind those factions unlock, and a
          reputation threshold.
        </p>
        <RepQuery rows={reputations} catalog={catalog} />
      </section>

      <section id="ledger" className="panel" aria-labelledby="ledger-heading">
        <h2 id="ledger-heading">Shared reputation ledger</h2>
        <p className="panel-lead">
          Everyone sees the same rows. Edit or delete any entry to keep the org
          books current.
        </p>
        <RepLedger
          rows={reputations}
          crewmates={crewmates}
          catalog={catalog}
        />
      </section>

      <footer className="site-footer">
        Faction catalog: Star Citizen Wiki `/api/factions` + mission kind map
        from `/api/missions`. Seed fallback ships offline.
      </footer>
    </div>
  );
}
