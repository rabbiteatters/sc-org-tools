"use client";

import Link from "next/link";
import { OrgSearch } from "@/components/org-search";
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

  return (
    <div className="app-shell">
      <SiteNav active="org" />
      <PageHeader
        title="Organisation"
        description="Personal tools stay unprefixed. Org view lives under /{ORG}/mine, /{ORG}/storage, and the rest — membership required."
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
            <OrgSearch />
          </Panel>
          <Panel
            headingId="org-heading"
            title="Active organisation"
            description={
              demo
                ? "Pick Personal or an RSI organisation. Initialize an org to load members and ranks in this browser."
                : "Selecting an org opens /{ORG}/home. Personal mode needs no org."
            }
            narrow
          >
            {selected ? (
              <p className="form-hint" data-testid="org-view-link">
                Org tools:{" "}
                <Link href={orgPath(selected, "home")}>{orgPath(selected, "home")}</Link>
              </p>
            ) : null}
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
