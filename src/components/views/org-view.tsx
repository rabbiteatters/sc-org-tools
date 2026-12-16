"use client";

import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { HandleSection } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import { paths } from "@/lib/app-paths";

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

  return (
    <div className="app-shell">
      <SiteNav active="org" />
      <PageHeader
        title="Organisation"
        description="Personal mode needs no org. Select an organisation to switch into org view, initialize members, and set rank permissions."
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
        <Panel
          headingId="org-heading"
          title="Active organisation"
          description={
            demo
              ? "Pick Personal or an RSI organisation. Initialize an org to load members and ranks in this browser."
              : "Personal mode keeps tools private to you. Org view uses membership and rank permissions."
          }
          narrow
        >
          <HandleSection
            account={account}
            orgSid={account.selectedOrgSid ?? orgSid}
            orgsLoading={orgsLoading}
            orgsError={orgsError}
            onRefresh={onRefresh}
          />
        </Panel>
      )}
    </div>
  );
}
