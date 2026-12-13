import { RepCrewmateForm } from "@/components/rep-crewmate-form";
import { RepCrewmateList } from "@/components/rep-crewmate-list";
import { RepLedger } from "@/components/rep-ledger";
import { RepQuery } from "@/components/rep-query";
import { RepUpdateForm } from "@/components/rep-update-form";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import type {
  Crewmate,
  CrewmateReputation,
  FactionCatalogPayload,
} from "@/lib/faction-types";

type RepViewProps = {
  catalog: FactionCatalogPayload;
  crewmates: Crewmate[];
  reputations: CrewmateReputation[];
};

export function RepView({ catalog, crewmates, reputations }: RepViewProps) {
  return (
    <div className="app-shell">
      <SiteNav active="rep" />

      <PageHeader
        title="Reputation"
        description="Shared org ledger of crewmate faction standings. Anyone can add, update and query who can run which missions."
        actions={
          <>
            <a className="btn-primary" href="#update-rep">
              Update reputation
            </a>
            <a className="btn-secondary" href="#who-can-run">
              Who can run…?
            </a>
          </>
        }
      />

      <div className="page-grid">
        <div className="page-col">
          <Panel
            id="roster"
            headingId="roster-heading"
            title="Crewmates"
            description="Org members on the shared roster. Adding a name is enough to start tracking faction rep."
          >
            <RepCrewmateForm />
            <RepCrewmateList crewmates={crewmates} />
          </Panel>

          <Panel
            id="update-rep"
            headingId="update-heading"
            title="Update reputation"
            description="Record a crewmate's rep value with a faction. Standing labels come from the wiki reputation ladder when available."
          >
            <RepUpdateForm crewmates={crewmates} catalog={catalog} />
          </Panel>
        </div>

        <div className="page-col">
          <Panel
            id="who-can-run"
            headingId="query-heading"
            title="Who can run…?"
            description="Filter by faction, mission type and a reputation threshold."
          >
            <RepQuery rows={reputations} catalog={catalog} />
          </Panel>

          <Panel
            id="ledger"
            headingId="ledger-heading"
            title="Reputation ledger"
            description="Everyone sees the same rows. Edit or delete any entry to keep the org books current."
          >
            <RepLedger
              rows={reputations}
              crewmates={crewmates}
              catalog={catalog}
            />
          </Panel>
        </div>
      </div>

      <footer className="site-footer">
        Faction catalog: Star Citizen Wiki factions and missions. A seed
        fallback ships offline.
      </footer>
    </div>
  );
}