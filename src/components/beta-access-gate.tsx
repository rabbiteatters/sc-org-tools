import { headers } from "next/headers";
import Link from "next/link";
import { BetaAccessUserPanel } from "@/components/beta-access-panel";
import { PageHeader } from "@/components/page-header";
import { SiteNav } from "@/components/site-nav";
import { currentAccount, getAccountState } from "@/lib/auth/accounts";
import { hasBetaAccess } from "@/lib/auth/beta-access";
import { isBetaInvitePathname } from "@/lib/auth/beta-invite-path";
import { hrefPath, isBetaChannel, prodHref } from "@/lib/channel";
import { paths } from "@/lib/app-paths";

/**
 * On the beta slot, signed-in users without a grant (and not the app owner)
 * see a redeem screen instead of the rest of the app. Guests can still reach
 * landing / Discord login so they can sign in and redeem.
 *
 * `/invite/<code>` is allowed through so shareable links can redeem under the gate.
 */
export async function BetaAccessGate({ children }: { children: React.ReactNode }) {
  if (!isBetaChannel()) return children;

  const headerList = await headers();
  const pathname = headerList.get("x-sc-pathname");
  if (isBetaInvitePathname(pathname)) return children;

  const row = await currentAccount();
  if (!row) return children;
  if (await hasBetaAccess(row.discord_id)) return children;

  const state = await getAccountState();

  return (
    <div className="app-shell" data-testid="beta-access-locked">
      <SiteNav />
      <PageHeader
        title="Beta access required"
        description="This test build is invite-only. Redeem a code, open an invite link, or use the stable site."
      />
      <BetaAccessUserPanel betaAccess={false} />
      <p className="access-note" role="status">
        <a href={prodHref("/")} className="btn-secondary">
          Open stable
        </a>{" "}
        {state.account ? (
          <Link href={paths.profile} className="btn-ghost">
            Profile
          </Link>
        ) : (
          <a href={hrefPath(paths.discordLogin(paths.profile))} className="btn-ghost">
            Sign in
          </a>
        )}
      </p>
    </div>
  );
}
