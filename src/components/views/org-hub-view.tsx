import Link from "next/link";
import { InitOrgButton } from "@/components/init-org-button";
import { OrgToolLinks } from "@/components/org-tool-links";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { paths } from "@/lib/app-paths";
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
  main: boolean;
  /** Verified RSI handle linked to an account in this app. */
  appVerified: boolean;
};

export function OrgHubView({
  details,
  membership,
  canInit = false,
  rsiPage = null,
  rsiError = null,
  members = [],
  membersTotal = null,
  ranks = [],
}: {
  details: OrgHubDetails;
  membership?: AccountOrg | null;
  /** Signed-in member of this org and app org not yet initialized. */
  canInit?: boolean;
  rsiPage?: RsiOrgPage | null;
  rsiError?: string | null;
  members?: OrgHubMemberRow[];
  membersTotal?: number | null;
  ranks?: string[];
}) {
  const title = rsiPage?.name ?? details.name ?? details.sid;
  const count =
    rsiPage?.memberCount ?? details.memberCount ?? membersTotal ?? members.length;

  return (
    <div className="app-shell" data-testid="org-hub" data-org={details.sid}>
      <SiteNav active="org" />
      <PageHeader
        title={title}
        description={`Organisation view for ${details.sid}. Tools and new entries are scoped to this org.`}
      />

      <Panel headingId="org-hub-details" title="Organisation details" narrow>
        <div className="org-hub-header">
          {rsiPage?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="org-hub-logo"
              src={rsiPage.logoUrl}
              alt=""
              width={72}
              height={72}
            />
          ) : null}
          <dl className="account-facts" data-testid="org-hub-details">
            <div>
              <dt>SID</dt>
              <dd>
                <strong className="account-org-sid">{details.sid}</strong>
              </dd>
            </div>
            <div>
              <dt>Name</dt>
              <dd>{title}</dd>
            </div>
            {rsiPage?.model ? (
              <div>
                <dt>Type</dt>
                <dd>{rsiPage.model}</dd>
              </div>
            ) : null}
            {rsiPage?.commitment ? (
              <div>
                <dt>Commitment</dt>
                <dd>{rsiPage.commitment}</dd>
              </div>
            ) : null}
            {rsiPage?.focus?.length ? (
              <div>
                <dt>Focus</dt>
                <dd>{rsiPage.focus.join(" · ")}</dd>
              </div>
            ) : null}
            <div>
              <dt>Members</dt>
              <dd data-testid="org-hub-member-count">
                {count != null ? count.toLocaleString("en-GB") : "—"}
              </dd>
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
                    {details.memberCount != null
                      ? ` · ${details.memberCount} members`
                      : ""}
                  </span>
                ) : (
                  <span className="badge" data-testid="org-hub-not-setup">
                    Not set up
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {rsiError ? (
          <p className="form-hint" role="status" data-testid="org-hub-rsi-error">
            {rsiError}
          </p>
        ) : null}

        {rsiPage?.introText ? (
          <div className="org-hub-blurb" data-testid="org-hub-intro">
            <h3 className="account-orgs-title">Description</h3>
            <p>{rsiPage.introText}</p>
          </div>
        ) : null}

        {canInit ? <InitOrgButton orgSid={details.sid} /> : null}

        <div className="form-actions">
          <Link href={paths.org} className="btn-secondary" data-testid="org-hub-manage">
            Manage / search orgs
          </Link>
          <Link href={paths.home} className="btn-ghost">
            Personal home
          </Link>
          <a
            href={`https://robertsspaceindustries.com/orgs/${encodeURIComponent(details.sid)}`}
            className="btn-ghost"
            target="_blank"
            rel="noreferrer"
          >
            View on RSI
          </a>
        </div>
      </Panel>

      {ranks.length ? (
        <Panel
          headingId="org-hub-ranks"
          title="Ranks"
          description="Ranks seen on the public RSI roster (sample)."
          narrow
        >
          <ul className="org-hub-rank-list" data-testid="org-hub-ranks">
            {ranks.map((rank) => (
              <li key={rank}>
                <span className="badge">{rank}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel
        headingId="org-hub-members"
        title="Members"
        description={
          membersTotal != null && membersTotal > members.length
            ? `Showing ${members.length} of ${membersTotal.toLocaleString("en-GB")} public members from RSI.`
            : "Public members from RSI. Green badge = verified account on this app."
        }
        narrow
      >
        {members.length === 0 ? (
          <p className="form-hint" data-testid="org-hub-members-empty">
            No public members loaded yet.
          </p>
        ) : (
          <ul className="org-hub-member-list" data-testid="org-hub-members">
            {members.map((member) => (
              <li
                key={member.nick}
                className="org-hub-member"
                data-testid={`org-hub-member-${member.nick}`}
                data-app-verified={member.appVerified ? "true" : "false"}
              >
                <span className="org-hub-member-name">
                  <a
                    href={`https://robertsspaceindustries.com/citizens/${encodeURIComponent(member.nick)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {member.nick}
                  </a>
                  {member.main ? <span className="badge">Main</span> : null}
                  {member.appVerified ? (
                    <span
                      className="badge badge-verified"
                      data-testid={`org-hub-member-verified-${member.nick}`}
                    >
                      verified
                    </span>
                  ) : null}
                </span>
                <span className="org-hub-member-rank">{member.rank ?? "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {(rsiPage?.historyText || rsiPage?.manifestoText || rsiPage?.charterText) && (
        <Panel headingId="org-hub-rsi-tabs" title="From RSI" narrow>
          {rsiPage.historyText ? (
            <div className="org-hub-blurb" data-testid="org-hub-history">
              <h3 className="account-orgs-title">History</h3>
              <p>{rsiPage.historyText}</p>
            </div>
          ) : null}
          {rsiPage.manifestoText ? (
            <div className="org-hub-blurb" data-testid="org-hub-manifesto">
              <h3 className="account-orgs-title">Manifesto</h3>
              <p>{rsiPage.manifestoText}</p>
            </div>
          ) : null}
          {rsiPage.charterText ? (
            <div className="org-hub-blurb" data-testid="org-hub-charter">
              <h3 className="account-orgs-title">Charter</h3>
              <p>{rsiPage.charterText}</p>
            </div>
          ) : null}
        </Panel>
      )}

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
      main: member.main,
      appVerified: verifiedLower.has(member.nick.toLowerCase()),
    }));
}
