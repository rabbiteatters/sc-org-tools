"use client";

import Link from "next/link";
import { OrgSearch } from "@/components/org-search";
import { OrgToolLinks } from "@/components/org-tool-links";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { HandleSection } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import { orgPath, paths } from "@/lib/app-paths";

export function OrgView({
  state,
  authError,
  onRefresh,
}: {
  state: AccountState;
  authError?: string | null;
  onRefresh?: () => void;
}) {
  const { account, demo = false, orgSid, orgsLoading = false, orgsError = null } = state;
  const selected = account?.selectedOrgSid ?? orgSid;
  const selectedOrg = account?.orgs?.find(
    (org) => selected && org.sid.toUpperCase() === selected.toUpperCase(),
  );

  return (
    <div className="app-shell">
      <SiteNav active="org" />
      <PageHeader
        title="Organisation"
        description="Search and manage orgs here. Org view tools live under /{ORG}/… — pick an org in the header or below."
      />

      {authError ? (
        <p className="form-error" role="alert" data-testid="auth-error">
          {authError}
        </p>
      ) : null}

      {!state.enabled ? (
        <Panel headingId="org-heading" title="Login not configured" narrow>
          <p className="empty-state compact">
            Discord login is off, so org membership checks are disabled. Tools still work for
            everyone.
          </p>
        </Panel>
      ) : !account ? (
        <Panel headingId="org-heading" title="Sign in required" narrow>
          <p className="panel-lead">Sign in and verify your RSI handle to manage organisations.</p>
          <div className="form-actions">
            <Link href={paths.landing} className="btn-primary">
              Go to landing
            </Link>
            <Link href={paths.profile} className="btn-secondary">
              Profile
            </Link>
          </div>
        </Panel>
      ) : !account.handleVerified ? (
        <Panel headingId="org-heading" title="Verify your handle first" narrow>
          <p className="panel-lead">
            Organisation tools unlock after RSI handle verification on your profile.
          </p>
          <div className="form-actions">
            <Link href={paths.profile} className="btn-primary" data-testid="org-goto-profile">
              Open profile
            </Link>
          </div>
        </Panel>
      ) : (
        <>
          <Panel
            headingId="org-search-heading"
            title="Search organisations"
            description="Find by SID or name. Each result shows whether it is already set up in this app."
            narrow
          >
            <OrgSearch
              backHref={selected ? orgPath(selected, "org") : paths.home}
            />
          </Panel>

          {selected ? (
            <Panel
              headingId="org-selected-heading"
              title={selectedOrg?.name ?? selected}
              description={`Active org ${selected}. Open tools under /${selected}/… or the org hub.`}
              narrow
            >
              <dl className="account-facts" data-testid="org-selected-details">
                <div>
                  <dt>SID</dt>
                  <dd>
                    <strong className="account-org-sid">{selected}</strong>
                  </dd>
                </div>
                <div>
                  <dt>Your rank</dt>
                  <dd>{selectedOrg?.rank ?? account.orgRank ?? "—"}</dd>
                </div>
                <div>
                  <dt>App status</dt>
                  <dd>
                    {account.selectedOrgInitialized ? (
                      <span className="badge badge-accent">
                        Set up
                        {account.selectedOrgMemberCount != null
                          ? ` · ${account.selectedOrgMemberCount} members`
                          : ""}
                      </span>
                    ) : (
                      <span className="badge">Not set up</span>
                    )}
                  </dd>
                </div>
              </dl>
              <div className="form-actions">
                <Link
                  href={orgPath(selected, "org")}
                  className="btn-primary"
                  data-testid="org-open-hub"
                >
                  Open org hub
                </Link>
              </div>
              <OrgToolLinks orgSid={selected} orgName={selectedOrg?.name} />
            </Panel>
          ) : null}

          <Panel
            headingId="org-heading"
            title="Select and initialize"
            description={
              demo
                ? "Set a default org or open a hub. Initialize loads members and ranks in this browser."
                : "Set a default org for the header, or open /{ORG} from the list. Personal mode needs no org."
            }
            narrow
          >
            <HandleSection
              account={account}
              orgSid={selected}
              orgsLoading={orgsLoading}
              orgsError={orgsError}
              onRefresh={onRefresh}
            />
          </Panel>
        </>
      )}
    </div>
  );
}
