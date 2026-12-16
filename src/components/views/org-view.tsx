"use client";

import Link from "next/link";
import { OrgSearch } from "@/components/org-search";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import type { AccountState } from "@/lib/auth/account-types";
import { orgPath, paths } from "@/lib/app-paths";

/** Personal `/org` — search orgs. Per-org config lives on `/{ORG}/manage`. */
export function OrgView({
  state,
  authError,
}: {
  state: AccountState;
  authError?: string | null;
  onRefresh?: () => void;
}) {
  const { account, orgSid } = state;
  const selected = account?.selectedOrgSid ?? orgSid;

  return (
    <div className="app-shell">
      <SiteNav active="org" />
      <PageHeader
        title="Organisation search"
        description="Find orgs by SID or name. Open a hub, then Manage for that org’s settings only."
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
          <p className="panel-lead">Sign in and verify your RSI handle to search organisations.</p>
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
          headingId="org-search-heading"
          title="Search organisations"
          description="Your orgs appear as brief cards above search. Search hits stay brief until you confirm opening the hub."
          narrow
        >
          <OrgSearch
            backHref={selected ? orgPath(selected, "org") : paths.home}
            memberships={account.orgs ?? []}
          />
        </Panel>
      )}
    </div>
  );
}
