import Link from "next/link";
import { HomeCustomizeBlock } from "@/components/home-customize-controls";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { getAccountState } from "@/lib/auth/accounts";
import { displayName } from "@/lib/auth/display-name";
import { resolveHomeLayoutForUser } from "@/lib/auth/home-layouts";
import { listOrgAnnouncements } from "@/lib/auth/org-announcements";
import { canEditOrgHomepage, getAppOrg } from "@/lib/auth/orgs";
import { orgManagePath, orgPath, paths, toolNav } from "@/lib/app-paths";
import { enabledWidgetIds, type HomeWidgetId } from "@/lib/home-widgets";
import { listMiningEntries } from "@/lib/mining";

export async function HomeToolPage({ orgSid = null }: { orgSid?: string | null }) {
  const state = await getAccountState();
  const account = state.account;
  const name = account
    ? displayName({
        rsiHandle: account.rsiHandle,
        fallback: account.globalName ?? account.username,
      })
    : null;
  // Widget/layout scope follows the route: /home = personal, /{ORG}/home = org.
  const layoutOrg = orgSid ?? null;
  // Tool links still follow the selected org when browsing personal /home.
  const navOrg = orgSid ?? account?.selectedOrgSid ?? null;
  const orgLabel = layoutOrg
    ? `Org view · ${layoutOrg}`
    : navOrg
      ? `Personal home · tools for ${navOrg}`
      : "Personal view";
  const nav = toolNav(navOrg);

  const [resolved, appOrg, announcements, recentEntries, canManageHome] = await Promise.all([
    resolveHomeLayoutForUser({
      discordId: account?.discordId ?? null,
      orgSid: layoutOrg,
    }),
    layoutOrg ? getAppOrg(layoutOrg) : Promise.resolve(null),
    layoutOrg ? listOrgAnnouncements(layoutOrg) : Promise.resolve([]),
    listMiningEntries().catch(() => []),
    layoutOrg && account
      ? canEditOrgHomepage(
          account.discordId,
          layoutOrg,
          account.orgs?.find((org) => org.sid.toUpperCase() === layoutOrg)?.rank ??
            account.orgRank,
          {
            orgMember:
              Boolean(
                account.orgs?.some((org) => org.sid.toUpperCase() === layoutOrg),
              ) ||
              (account.selectedOrgSid?.toUpperCase() === layoutOrg &&
                Boolean(account.orgMember)),
          },
        )
      : Promise.resolve(false),
  ]);

  const recent = recentEntries.slice(0, 5);
  const widgetIds = enabledWidgetIds(resolved.layout);

  return (
    <div className="app-shell" data-testid="home-page">
      <SiteNav active="home" />
      <PageHeader
        title="Home"
        description={
          name
            ? `Welcome back, ${name}. Personal tools stay at /mine and friends; org view lives under /{ORG}/…`
            : "Sign in to keep your mining, storage, craft, and reputation data."
        }
        actions={
          layoutOrg ? (
            <Link href={orgPath(layoutOrg, "org")} className="btn-ghost" data-testid="home-org-hub">
              Org hub
            </Link>
          ) : null
        }
      />

      {account || layoutOrg || navOrg ? (
        <p className="access-note" role="status" data-testid="home-view-mode">
          <span className="badge badge-accent">{orgLabel}</span>
          {account?.handleVerified
            ? " Your RSI handle is verified."
            : account
              ? " Verify your RSI handle on Profile to unlock holding controls."
              : null}
        </p>
      ) : state.enabled ? (
        <p className="access-note" role="status">
          <Link href={paths.landing}>Sign in</Link> on the landing page, or open a tool to
          browse read-only.
        </p>
      ) : null}

      {account ? (
        <HomeCustomizeBlock
          orgSid={layoutOrg}
          layout={resolved.layout}
          source={resolved.source}
          hasPersonalOverride={resolved.hasPersonalOverride}
        />
      ) : null}

      {widgetIds.map((id) =>
        renderWidget(id, {
          nav,
          activeOrg: layoutOrg,
          account,
          appOrg,
          announcements,
          recent,
          canManageHome,
          name,
        }),
      )}
    </div>
  );
}

type WidgetContext = {
  nav: ReturnType<typeof toolNav>;
  activeOrg: string | null;
  account: Awaited<ReturnType<typeof getAccountState>>["account"];
  appOrg: Awaited<ReturnType<typeof getAppOrg>>;
  announcements: Awaited<ReturnType<typeof listOrgAnnouncements>>;
  recent: Awaited<ReturnType<typeof listMiningEntries>>;
  canManageHome: boolean;
  name: string | null;
};

function renderWidget(id: HomeWidgetId, ctx: WidgetContext) {
  switch (id) {
    case "tools":
      return (
        <Panel
          key="tools"
          headingId="home-tools"
          title="Tools"
          description="Open a tool — no org required for personal mode."
        >
          <ul className="home-tool-list" data-testid="home-tool-list">
            {ctx.nav
              .filter((link) => link.key !== "home")
              .map((link) => (
                <li key={link.key}>
                  <Link href={link.href} className="btn-secondary home-tool-link">
                    {link.label}
                  </Link>
                </li>
              ))}
          </ul>
        </Panel>
      );

    case "announcements":
      if (!ctx.activeOrg) return null;
      return (
        <Panel
          key="announcements"
          headingId="home-announcements"
          title="Announcements"
          description={`Updates from ${ctx.activeOrg}.`}
          actions={
            ctx.canManageHome ? (
              <Link
                href={orgManagePath(ctx.activeOrg)}
                className="btn-ghost"
                data-testid="home-announcements-manage"
              >
                Manage
              </Link>
            ) : null
          }
        >
          {ctx.announcements.length === 0 ? (
            <p className="form-hint" data-testid="home-announcements-empty">
              No announcements yet.
            </p>
          ) : (
            <ul className="home-announcement-list" data-testid="home-announcement-list">
              {ctx.announcements.map((item) => (
                <li key={item.id} className="home-announcement" data-testid="home-announcement">
                  <div className="home-announcement-title-row">
                    {item.pinned ? <span className="badge badge-accent">Pinned</span> : null}
                    <strong>{item.title}</strong>
                  </div>
                  <p className="home-announcement-body">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      );

    case "org_brief":
      if (!ctx.activeOrg) return null;
      return (
        <Panel
          key="org_brief"
          headingId="home-org-brief"
          title="Org brief"
          description={`${ctx.appOrg?.name ?? ctx.activeOrg} at a glance.`}
        >
          <dl className="account-facts" data-testid="home-org-brief">
            <div>
              <dt>SID</dt>
              <dd>
                <strong className="account-org-sid">{ctx.activeOrg}</strong>
              </dd>
            </div>
            <div>
              <dt>Home</dt>
              <dd>{ctx.appOrg?.homeLocation ?? "Not set"}</dd>
            </div>
            <div>
              <dt>Default refinery</dt>
              <dd>{ctx.appOrg?.defaultRefineryLocation ?? "Not set"}</dd>
            </div>
            <div>
              <dt>Members (synced)</dt>
              <dd>{ctx.appOrg ? ctx.appOrg.memberCount : "Not set up"}</dd>
            </div>
          </dl>
          <div className="form-actions">
            <Link href={orgPath(ctx.activeOrg, "org")} className="btn-secondary">
              Open org hub
            </Link>
          </div>
        </Panel>
      );

    case "recent":
      return (
        <Panel
          key="recent"
          headingId="home-recent"
          title="Recent mining"
          description="Latest lots you can see."
          actions={
            <Link
              href={ctx.activeOrg ? orgPath(ctx.activeOrg, "mining") : paths.mine}
              className="btn-ghost"
            >
              All mining
            </Link>
          }
        >
          {ctx.recent.length === 0 ? (
            <p className="form-hint" data-testid="home-recent-empty">
              No mining lots yet.
            </p>
          ) : (
            <ul className="home-recent-list" data-testid="home-recent-list">
              {ctx.recent.map((entry) => (
                <li key={entry.id} className="home-recent-item">
                  <strong>{entry.material_name}</strong>
                  <span className="form-hint">
                    {entry.quantity} · {entry.location || "Unknown location"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      );

    case "account":
      return (
        <Panel
          key="account"
          headingId="home-account"
          title="Account"
          description="Sign-in and RSI verification."
        >
          {ctx.account ? (
            <dl className="account-facts" data-testid="home-account">
              <div>
                <dt>Display</dt>
                <dd>{ctx.name ?? ctx.account.username}</dd>
              </div>
              <div>
                <dt>RSI handle</dt>
                <dd>
                  {ctx.account.rsiHandle ?? "Not linked"}
                  {ctx.account.handleVerified ? (
                    <span className="badge badge-accent">Verified</span>
                  ) : null}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="form-hint">
              <Link href={paths.landing}>Sign in</Link> to save your homepage layout.
            </p>
          )}
          <div className="form-actions">
            <Link href={paths.profile} className="btn-secondary">
              Profile
            </Link>
          </div>
        </Panel>
      );

    case "manage_link":
      if (!ctx.activeOrg) return null;
      return (
        <Panel
          key="manage_link"
          headingId="home-manage"
          title="Manage"
          description="Ranks, locations, homepage default, and announcements."
        >
          <div className="form-actions" data-testid="home-manage-link">
            <Link href={orgManagePath(ctx.activeOrg)} className="btn-secondary">
              Open manage
            </Link>
            {ctx.canManageHome ? (
              <span className="form-hint">You can edit the org homepage default.</span>
            ) : (
              <span className="form-hint">View settings; editors need 4–5 stars or top-two.</span>
            )}
          </div>
        </Panel>
      );

    default:
      return null;
  }
}
