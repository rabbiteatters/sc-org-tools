import { headers } from "next/headers";
import Link from "next/link";
import { BetaAccessDeniedPopup } from "@/components/beta-access-denied-dialog";
import { BetaAccessUserPanel } from "@/components/beta-access-panel";
import { PageHeader } from "@/components/page-header";
import { SiteNav } from "@/components/site-nav";
import { getAccountState } from "@/lib/auth/accounts";
import { getBetaAccessStanding, hasBetaAccess } from "@/lib/auth/beta-access";
import { currentDiscordId } from "@/lib/auth/session";
import {
  isBetaAccountPathname,
  isBetaGuestAllowedPathname,
  isBetaInvitePathname,
  isBetaSignedInExemptPathname,
  stripBetaBasePath,
} from "@/lib/auth/beta-invite-path";
import { hrefPath, isBetaChannel, prodHref } from "@/lib/channel";
import { paths } from "@/lib/app-paths";

/** Resolve the current path for gate checks (middleware stamp + fallbacks). */
async function readGatePathname(): Promise<string | null> {
  const headerList = await headers();
  const raw =
    headerList.get("x-sc-pathname") ||
    headerList.get("x-matched-path") ||
    headerList.get("x-invoke-path") ||
    headerList.get("next-url") ||
    null;
  if (!raw) return null;
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      return stripBetaBasePath(new URL(raw).pathname);
    }
  } catch {
    /* ignore bad URL */
  }
  return stripBetaBasePath(raw);
}

/**
 * Beta slot lock:
 * - Guests: landing `/`, `/invite/<code>`, `/profile`, `/settings`.
 * - Signed-in without grant: same account paths + redeem gate elsewhere.
 * - Invite paths always exempt.
 * - Lock screens open an error popup prompting for an invite code.
 */
export async function BetaAccessGate({ children }: { children: React.ReactNode }) {
  if (!isBetaChannel()) return children;

  const pathname = await readGatePathname();

  if (isBetaInvitePathname(pathname) || isBetaAccountPathname(pathname)) {
    return children;
  }

  const discordId = await currentDiscordId();
  if (discordId) {
    // Owner bypass is keyed off the Discord session, not a local grant row.
    if (await hasBetaAccess(discordId)) return children;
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
  const standing = discordId
    ? await getBetaAccessStanding(discordId)
    : { allowed: false, revoked: false, renewRequested: false };

  return (
    <div className="app-shell" data-testid="beta-access-locked">
      <SiteNav />
      <PageHeader
        title="Beta access required"
        description={
          standing.revoked
            ? "The invite you used was revoked. Request a renew, or redeem a new code."
            : "This test build is invite-only. Redeem a code, open an invite link, or use the stable site."
        }
      />
      <BetaAccessUserPanel
        betaAccess={false}
        betaAccessRevoked={standing.revoked}
        betaRenewRequested={standing.renewRequested}
      />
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
      <BetaAccessDeniedPopup
        mode="signed-in"
        revoked={standing.revoked}
        renewRequested={standing.renewRequested}
      />
    </div>
  );
}
