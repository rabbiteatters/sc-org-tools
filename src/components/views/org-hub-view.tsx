import Link from "next/link";
import { OrgHubCacheControls } from "@/components/org-hub-cache-controls";
import { OrgHubTabs } from "@/components/org-hub-tabs";
import { Panel } from "@/components/panel";
import { RankDisplay } from "@/components/rank-display";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
import { orgManagePath, paths } from "@/lib/app-paths";
import type { AccountOrg } from "@/lib/auth/account-types";
import type { RsiOrgMember, RsiOrgPage } from "@/lib/rsi/parse";

export type OrgHubDetails = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  configured: boolean;
  memberCount: number | null;
  initializedAt: string | null;
};

export type OrgHubMemberRow = {
  nick: string;
  rank: string | null;
  /** RSI rank.level when scraped from member card stars. */
  rankLevel: number | null;
  main: boolean;
  /** Verified RSI handle linked to an account in this app. */
  appVerified: boolean;
};

export type OrgHubCacheMeta = {
  fetchedAt: number | null;
  canForceReload: boolean;
  reloadAvailableAt: number | null;
  /** App owner may force-reload without the 30‑minute cooldown. */
  adminBypass?: boolean;
};

export function OrgHubView({
  details,
  membership,
  rsiPage = null,
  rsiError = null,
  members = [],
  membersTotal = null,
  ranks = [],
  rankLevels = {},
  cache = null,
}: {
  details: OrgHubDetails;
  membership?: AccountOrg | null;
  rsiPage?: RsiOrgPage | null;
  rsiError?: string | null;
  members?: OrgHubMemberRow[];
  membersTotal?: number | null;
  ranks?: string[];
  /** Lowercased rank name → RSI level (0–5). */
  rankLevels?: Record<string, number>;
  cache?: OrgHubCacheMeta | null;
}) {
  const title = rsiPage?.name ?? details.name ?? details.sid;
  const count =
    rsiPage?.memberCount ?? details.memberCount ?? membersTotal ?? members.length;

  return (
    <div className="app-shell" data-testid="org-hub" data-org={details.sid}>
      <SiteNav active="org" />

      <header className="org-hub-hero" data-testid="org-hub-details">
        <div className="org-hub-hero-top">
          <div className="org-hub-title-row">
            <Link href={paths.org} className="org-hub-back" data-testid="org-hub-back">
              Back
            </Link>
            <h1 className="org-hub-title view-scope-title">
              <ViewScopeTitle
                title="Hub"
                orgSid={details.sid}
                orgName={title}
                titleTestId="org-hub-title-name"
                orgNameTestId="org-hub-title-sid"
              />
            </h1>
            {cache ? (
              <OrgHubCacheControls
                orgSid={details.sid}
                fetchedAt={cache.fetchedAt}
                canForceReload={cache.canForceReload || Boolean(cache.adminBypass)}
                reloadAvailableAt={cache.adminBypass ? null : cache.reloadAvailableAt}
                adminBypass={Boolean(cache.adminBypass)}
              />
            ) : null}
          </div>
          <div className="org-hub-aside-links">
            <a
              href={`https://robertsspaceindustries.com/orgs/${encodeURIComponent(details.sid)}`}
              className="org-hub-text-link"
              target="_blank"
              rel="noreferrer"
              data-testid="org-hub-rsi"
            >
              View on RSI
            </a>
            <Link
              href={orgManagePath(details.sid)}
              className="org-hub-text-link"
              data-testid="org-hub-manage"
            >
              Manage
            </Link>
          </div>
        </div>

        <div className="org-hub-header">
          {rsiPage?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="org-hub-logo"
              src={rsiPage.logoUrl}
              alt=""
              width={96}
              height={96}
            />
          ) : (
            <div className="org-hub-logo org-hub-logo-fallback" aria-hidden="true">
              {details.sid.slice(0, 2)}
            </div>
          )}

          <div className="org-hub-heading-meta">
            <ul className="org-hub-tags">
              {rsiPage?.model ? <li className="org-hub-tag">{rsiPage.model}</li> : null}
              {rsiPage?.commitment ? (
                <li className="org-hub-tag">{rsiPage.commitment}</li>
              ) : null}
              {rsiPage?.focus?.map((focus) => (
                <li key={focus} className="org-hub-tag org-hub-tag-focus">
                  {focus}
                </li>
              ))}
            </ul>

            <p className="org-hub-member-line" data-testid="org-hub-member-count">
              {count != null ? `${count.toLocaleString("en-GB")} members` : "Members unknown"}
              {details.configured ? (
                <span className="badge badge-accent" data-testid="org-hub-setup">
                  Set up
                  {details.memberCount != null ? ` · ${details.memberCount} in app` : ""}
                </span>
              ) : (
                <span className="badge" data-testid="org-hub-not-setup">
                  Not set up
                </span>
              )}
            </p>

            <p className="org-hub-your-rank">
              Your rank:{" "}
              <RankDisplay
                rank={details.rank ?? membership?.rank}
                allRanks={ranks}
                rankLevels={rankLevels}
                testId="org-hub-your-rank"
              />
            </p>
          </div>
        </div>
      </header>

      <Panel
        headingId="org-hub-profile"
        title="Organisation profile"
        description="Description above the tabs; Details, Members, and Tools share the tab row."
        narrow
      >
        <div className="org-hub-profile-body">
          {rsiError ? (
            <p className="form-hint" role="status" data-testid="org-hub-rsi-error">
              {rsiError}
            </p>
          ) : null}

          {rsiPage?.introText ? (
            <div className="org-hub-blurb org-hub-intro" data-testid="org-hub-intro">
              <h2 className="org-hub-section-label">Description</h2>
              <p>{rsiPage.introText}</p>
            </div>
          ) : null}

          <OrgHubTabs
            orgSid={details.sid}
            orgName={details.name}
            rsiPage={rsiPage}
            members={members}
            membersTotal={membersTotal}
            ranks={ranks}
            rankLevels={rankLevels}
          />
        </div>
      </Panel>
    </div>
  );
}

/** Map RSI roster rows into hub member rows (verified set is lowercased). */
export function mapHubMembers(
  members: RsiOrgMember[],
  verifiedLower: Set<string>,
): OrgHubMemberRow[] {
  return members
    .filter((member) => !member.hidden && member.nick)
    .map((member) => ({
      nick: member.nick,
      rank: member.rank,
      rankLevel: member.rankLevel,
      main: member.main,
      appVerified: verifiedLower.has(member.nick.toLowerCase()),
    }));
}
