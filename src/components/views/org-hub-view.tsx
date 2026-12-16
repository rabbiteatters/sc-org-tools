import Link from "next/link";
import { OrgToolLinks } from "@/components/org-tool-links";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { paths } from "@/lib/app-paths";
import type { AccountOrg } from "@/lib/auth/account-types";

export type OrgHubDetails = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  configured: boolean;
  memberCount: number | null;
  initializedAt: string | null;
};

export function OrgHubView({
  details,
  membership,
}: {
  details: OrgHubDetails;
  membership?: AccountOrg | null;
}) {
  const title = details.name ?? details.sid;

  return (
    <div className="app-shell" data-testid="org-hub" data-org={details.sid}>
      <SiteNav active="org" />
      <PageHeader
        title={title}
        description={`Organisation view for ${details.sid}. Tools and new entries are scoped to this org.`}
      />

      <Panel headingId="org-hub-details" title="Organisation details" narrow>
        <dl className="account-facts" data-testid="org-hub-details">
          <div>
            <dt>SID</dt>
            <dd>
              <strong className="account-org-sid">{details.sid}</strong>
            </dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd>{details.name ?? "—"}</dd>
          </div>
          <div>
            <dt>Your rank</dt>
            <dd>
              {details.rank ?? membership?.rank ?? "—"}
              {details.main || membership?.main ? (
                <span className="badge">Main</span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>App status</dt>
            <dd>
              {details.configured ? (
                <span className="badge badge-accent" data-testid="org-hub-setup">
                  Set up
                  {details.memberCount != null ? ` · ${details.memberCount} members` : ""}
                </span>
              ) : (
                <span className="badge" data-testid="org-hub-not-setup">
                  Not set up
                </span>
              )}
            </dd>
          </div>
        </dl>
        <div className="form-actions">
          <Link href={paths.org} className="btn-secondary" data-testid="org-hub-manage">
            Manage / search orgs
          </Link>
          <Link href={paths.home} className="btn-ghost">
            Personal home
          </Link>
        </div>
      </Panel>

      <Panel
        headingId="org-hub-tools"
        title="Org tools"
        description="Open mining, storage, craft, and more under this organisation’s slug."
        narrow
      >
        <OrgToolLinks orgSid={details.sid} orgName={details.name} />
      </Panel>
    </div>
  );
}
