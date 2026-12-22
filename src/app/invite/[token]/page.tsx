import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { paths } from "@/lib/app-paths";
import { currentAccount } from "@/lib/auth/accounts";
import {
  hasBetaAccess,
  normalizeBetaCode,
  redeemBetaInviteCode,
} from "@/lib/auth/beta-access";
import { authEnabled } from "@/lib/auth/config";
import { betaHref, hrefPath, isBetaChannel } from "@/lib/channel";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
};

/** Land on beta home without double-prefixing basePath on the beta slot. */
function afterRedeemHref(): string {
  return isBetaChannel() ? paths.home : betaHref(paths.home);
}

/**
 * Shareable beta invite: `/invite/<code>` (live URL `/beta/invite/<code>`).
 * Signs the visitor in via Discord if needed, redeems the code, then opens beta.
 */
export default async function BetaInvitePage({ params }: PageProps) {
  const { token: rawToken } = await params;
  const code = normalizeBetaCode(decodeURIComponent(rawToken ?? ""));
  const inviteNext = code ? paths.invite(code) : paths.profile;
  const betaHome = betaHref(paths.home);
  const redeemTarget = afterRedeemHref();

  if (!code || code.length < 6) {
    return (
      <InviteShell
        title="Invalid invite link"
        description="This beta invite link is missing a code."
      >
        <p className="form-error" role="alert" data-testid="beta-invite-invalid">
          Ask the sender for a fresh invite link.
        </p>
        <div className="form-actions">
          <a href={betaHome} className="btn-secondary" data-testid="beta-invite-open-beta">
            Open beta
          </a>
          <Link href={paths.profile} className="btn-ghost">
            Profile
          </Link>
        </div>
      </InviteShell>
    );
  }

  if (!authEnabled()) {
    return (
      <InviteShell
        title="Beta invite"
        description="Discord login is not configured on this build."
      >
        <p className="form-error" role="alert">
          Sign-in is unavailable right now.
        </p>
      </InviteShell>
    );
  }

  const row = await currentAccount();
  if (!row) {
    return (
      <InviteShell
        title="You're invited to beta"
        description="Sign in with Discord to unlock the test build."
      >
        <Panel
          headingId="beta-invite-sign-in-heading"
          title="Redeem invite"
          description={`Code ${code}`}
          narrow
        >
          <div className="account-block" data-testid="beta-invite-guest">
            <p className="form-hint">
              After Discord login you will return here and receive beta access automatically.
            </p>
            <div className="form-actions">
              <a
                href={hrefPath(paths.discordLogin(inviteNext))}
                className="btn-primary"
                data-testid="beta-invite-sign-in"
              >
                Sign in with Discord
              </a>
            </div>
          </div>
        </Panel>
      </InviteShell>
    );
  }

  if (await hasBetaAccess(row.discord_id)) {
    redirect(redeemTarget);
  }

  const result = await redeemBetaInviteCode({
    discordId: row.discord_id,
    code,
  });

  if (result.ok) {
    redirect(redeemTarget);
  }

  return (
    <InviteShell
      title="Invite could not be redeemed"
      description="This beta invite link did not unlock access."
    >
      <Panel
        headingId="beta-invite-error-heading"
        title="Redeem failed"
        description={`Code ${code}`}
        narrow
      >
        <div className="account-block" data-testid="beta-invite-failed">
          <p className="form-error" role="alert" data-testid="beta-invite-error">
            {result.error}
          </p>
          <div className="form-actions">
            <Link href={paths.settings} className="btn-primary" data-testid="beta-invite-settings">
              Enter a code on Settings
            </Link>
            <a href={betaHome} className="btn-ghost">
              Try beta
            </a>
          </div>
        </div>
      </Panel>
    </InviteShell>
  );
}

function InviteShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell" data-testid="beta-invite-page">
      <SiteNav />
      <PageHeader title={title} description={description} />
      {children}
    </div>
  );
}
