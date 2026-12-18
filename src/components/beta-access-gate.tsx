import { headers } from "next/headers";
import Link from "next/link";
import { BetaAccessDeniedPopup } from "@/components/beta-access-denied-dialog";
import { BetaAccessUserPanel } from "@/components/beta-access-panel";
import { PageHeader } from "@/components/page-header";
import { SiteNav } from "@/components/site-nav";
import { currentAccount, getAccountState } from "@/lib/auth/accounts";
import { hasBetaAccess } from "@/lib/auth/beta-access";
import {
  isBetaGuestAllowedPathname,
  isBetaInvitePathname,
  isBetaSignedInExemptPathname,
} from "@/lib/auth/beta-invite-path";
import { hrefPath, isBetaChannel, prodHref } from "@/lib/channel";
import { paths } from "@/lib/app-paths";

/**
 * Beta slot lock:
 * - Guests may only open landing `/` and `/invite/<code>` (sign in / redeem).
 * - Signed-in users without owner/grant may still open Profile + Settings
 *   (redeem / theme / account); other routes get the redeem gate.
 * - Invite paths are always exempt.
 * - Lock screens open an error popup prompting for an invite code.
 * - No preview / temp-login bypass into tool chrome.
 */
export async function BetaAccessGate({ children }: { children: React.ReactNode }) {
  if (!isBetaChannel()) return children;

  const headerList = await headers();
  const pathname = headerList.get("x-sc-pathname");

  if (isBetaInvitePathname(pathname)) return children;

  const row = await currentAccount();
  if (row) {
    if (await hasBetaAccess(row.discord_id)) return children;
    if (isBetaSignedInExemptPathname(pathname)) return children;
  } else if (isBetaGuestAllowedPathname(pathname)) {
    return children;
  } else {
    return (
      <div className="app-shell" data-testid="beta-access-locked">
        <SiteNav />
        <PageHeader
          title="Beta access required"
          description="This test build is invite-only. Sign in with Discord, then redeem an invite link or code."
        />
        <p className="access-note" role="status" data-testid="beta-guest-lock">
          <a
            href={hrefPath(paths.discordLogin(paths.landing))}
            className="btn-primary"
            data-testid="beta-guest-sign-in"
          >
            Sign in with Discord
          </a>{" "}
          <a href={prodHref("/")} className="btn-secondary">
            Open stable
          </a>{" "}
          <Link href={paths.landing} className="btn-ghost">
            Landing
          </Link>
        </p>
        <BetaAccessDeniedPopup mode="guest" />
      </div>
    );
  }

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
          <Link href={paths.profile} className="btn-ghost" data-testid="beta-lock-profile">
            Profile
          </Link>
        ) : (
          <a href={hrefPath(paths.discordLogin(paths.profile))} className="btn-ghost">
            Sign in
          </a>
        )}
      </p>
      <BetaAccessDeniedPopup mode="signed-in" />
    </div>
  );
}
