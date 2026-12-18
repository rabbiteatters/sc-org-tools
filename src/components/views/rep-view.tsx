import { RepCrewmateForm } from "@/components/rep-crewmate-form";
import { RepCrewmateList } from "@/components/rep-crewmate-list";
import { RepLedger } from "@/components/rep-ledger";
import { RepQuery } from "@/components/rep-query";
import { RepUpdateForm } from "@/components/rep-update-form";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
import type {
  Crewmate,
  CrewmateReputation,
  FactionCatalogPayload,
} from "@/lib/faction-types";

type RepViewProps = {
  catalog: FactionCatalogPayload;
  crewmates: Crewmate[];
  reputations: CrewmateReputation[];
  viewOrgSid?: string | null;
};

export function RepView({
  catalog,
  crewmates,
  reputations,
  viewOrgSid = null,
}: RepViewProps) {
  return (
    <div className="app-shell">
      <SiteNav active="rep" />

      <PageHeader
        title={<ViewScopeTitle title="Reputation" orgSid={viewOrgSid} />}
        description="Shared ledger of crewmate faction standings."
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
            description="Org roster. A name is enough to track rep."
          >
            <RepCrewmateForm />
            <RepCrewmateList crewmates={crewmates} />
          </Panel>

          <Panel
            id="update-rep"
            headingId="update-heading"
            title="Update reputation"
            description="Record a crewmate's rep with a faction."
          >
            <RepUpdateForm crewmates={crewmates} catalog={catalog} />
          </Panel>
        </div>

        <div className="page-col">
          <Panel
            id="who-can-run"
            headingId="query-heading"
            title="Who can run…?"
            description="Filter by faction, mission type and rep threshold."
          >
            <RepQuery rows={reputations} catalog={catalog} />
          </Panel>

          <Panel
            id="ledger"
            headingId="ledger-heading"
            title="Reputation ledger"
            description="Shared rows. Edit or delete to keep them current."
          >
            <RepLedger
              rows={reputations}
              crewmates={crewmates}
              catalog={catalog}
            />
          </Panel>
        </div>
      </div>

      <p className="site-footer-attribution">
        Faction catalog: Star Citizen Wiki factions and missions. A seed
        fallback ships offline.
      </p>
    </div>
  );
}