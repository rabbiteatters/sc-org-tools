import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { getAccountState } from "@/lib/auth/accounts";
import { displayName } from "@/lib/auth/display-name";
import { paths, TOOL_NAV } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const state = await getAccountState();
  const account = state.account;
  const name = account
    ? displayName({
        rsiHandle: account.rsiHandle,
        fallback: account.globalName ?? account.username,
      })
    : null;
  const orgLabel = account?.selectedOrgSid
    ? `Org view · ${account.selectedOrgSid}`
    : "Personal view";

  return (
    <div className="app-shell">
      <SiteNav active="home" />
      <PageHeader
        title="Home"
        description={
          name
            ? `Welcome back, ${name}. Tools work in personal mode; pick an org in the header to switch into org view.`
            : "Sign in to keep your mining, storage, craft, and reputation data."
        }
      />

      {account ? (
        <p className="access-note" role="status" data-testid="home-view-mode">
          <span className="badge badge-accent">{orgLabel}</span>
          {account.handleVerified
            ? " Your RSI handle is verified."
            : " Verify your RSI handle on Profile to unlock holding controls."}
        </p>
      ) : state.enabled ? (
        <p className="access-note" role="status">
          <Link href={paths.landing}>Sign in</Link> on the landing page, or open a tool to
          browse read-only.
        </p>
      ) : null}

      <Panel headingId="home-tools" title="Tools" description="Open a tool — no org required.">
        <ul className="home-tool-list" data-testid="home-tool-list">
          {TOOL_NAV.filter((link) => link.key !== "home").map((link) => (
            <li key={link.key}>
              <Link href={link.href} className="btn-secondary home-tool-link">
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href={paths.profile} className="btn-ghost home-tool-link">
              Profile
            </Link>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
