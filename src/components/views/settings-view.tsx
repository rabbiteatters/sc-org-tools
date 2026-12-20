"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BetaAccessOwnerPanel, BetaAccessUserPanel } from "@/components/beta-access-panel";
import { BetaAccessPromptButton } from "@/components/beta-access-denied-dialog";
import { BetaChannelToggle } from "@/components/beta-channel-toggle";
import { DefaultOrgSettings } from "@/components/default-org-settings";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { useTheme } from "@/components/theme-provider";
import type { AccountView } from "@/lib/auth/account-types";
import type {
  BetaAccessGrant,
  BetaInviteCode,
  BetaRenewRequest,
} from "@/lib/auth/beta-access";
import { AUTH_CHANGED_EVENT } from "@/lib/auth/session-events";
import { paths } from "@/lib/app-paths";
import { buildSha } from "@/lib/build-info";
import { hrefPath, isBetaChannel } from "@/lib/channel";

type SessionPayload = {
  enabled: boolean;
  user: {
    betaAccess?: boolean;
    betaAccessRevoked?: boolean;
    betaRenewRequested?: boolean;
  } | null;
};

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

function AppearancePanel() {
  const { theme, setTheme } = useTheme();

  return (
    <Panel
      headingId="settings-appearance-heading"
      title="Appearance"
      description="Quick theme switch for the whole app."
      narrow
    >
      <div className="settings-row" data-testid="settings-theme">
        <div className="settings-row-copy">
          <strong>Theme</strong>
          <p className="form-hint">Prefer dark for SC Org Tools; light is available too.</p>
        </div>
        <div className="settings-theme-controls" role="group" aria-label="Theme">
          <button
            type="button"
            className={theme === "dark" ? "btn-secondary settings-choice active" : "btn-secondary settings-choice"}
            data-testid="settings-theme-dark"
            aria-pressed={theme === "dark"}
            onClick={() => setTheme("dark")}
          >
            Dark
          </button>
          <button
            type="button"
            className={theme === "light" ? "btn-secondary settings-choice active" : "btn-secondary settings-choice"}
            data-testid="settings-theme-light"
            aria-pressed={theme === "light"}
            onClick={() => setTheme("light")}
          >
            Light
          </button>
        </div>
      </div>
    </Panel>
  );
}

function ChannelPanel({
  betaAccess,
  betaAccessRevoked = false,
  betaRenewRequested = false,
}: {
  betaAccess: boolean;
  betaAccessRevoked?: boolean;
  betaRenewRequested?: boolean;
}) {
  const onBeta = isBetaChannel();
  const sha = buildSha();

  return (
    <Panel
      headingId="settings-channel-heading"
      title="App version"
      description="Switch between the stable site and the /beta test build. Without access, Beta asks for an invite code."
      narrow
    >
      <div className="settings-row" data-testid="settings-channel">
        <div className="settings-row-copy">
          <strong>Channel</strong>
          <p className="form-hint">
            Running{" "}
            <code data-testid="settings-channel-current">
              {onBeta ? "beta" : "prod"}
              {sha ? ` · ${sha}` : ""}
            </code>
            .
            {!betaAccess
              ? betaAccessRevoked
                ? " Your beta invite was revoked. Request a renew below, or redeem a new code."
                : " Ask an admin for an invite code, then redeem it below."
              : null}
          </p>
        </div>
        <div className="settings-channel-controls">
          {betaAccess ? (
            <BetaChannelToggle layout="settings" />
          ) : (
            <div
              className="settings-channel-toggle"
              data-testid="settings-channel-locked"
              data-channel={onBeta ? "beta" : "prod"}
              role="group"
              aria-label="App channel"
            >
              <span
                className="btn-secondary settings-choice active"
                data-testid="settings-channel-stable"
                aria-current="true"
                title="Stable build"
              >
                Stable
              </span>
              <BetaAccessPromptButton
                className="btn-secondary settings-choice"
                revoked={betaAccessRevoked}
                renewRequested={betaRenewRequested}
              >
                Beta
              </BetaAccessPromptButton>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

/** App settings: theme, channel, default organisation, and beta access. */
export function SettingsView({
  account = null,
  orgsLoading = false,
  orgsError = null,
  betaInvites = [],
  betaGrants = [],
  betaRenewRequests = [],
  onRefresh,
}: {
  account?: AccountView | null;
  orgsLoading?: boolean;
  orgsError?: string | null;
  betaInvites?: BetaInviteCode[];
  betaGrants?: BetaAccessGrant[];
  betaRenewRequests?: BetaRenewRequest[];
  onRefresh?: () => void;
}) {
  const pathname = usePathname();
  const [betaAccess, setBetaAccess] = useState(Boolean(account?.betaAccess));
  const [betaAccessRevoked, setBetaAccessRevoked] = useState(Boolean(account?.betaAccessRevoked));
  const [betaRenewRequested, setBetaRenewRequested] = useState(Boolean(account?.betaRenewRequested));
  const [ready, setReady] = useState(PREVIEW || account !== undefined);

  useEffect(() => {
    if (PREVIEW) {
      setReady(true);
      return;
    }
    let cancelled = false;
    function load() {
      fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: SessionPayload | null) => {
          if (cancelled || !body) return;
          setBetaAccess(Boolean(body.user?.betaAccess));
          setBetaAccessRevoked(Boolean(body.user?.betaAccessRevoked));
          setBetaRenewRequested(Boolean(body.user?.betaRenewRequested));
          setReady(true);
        })
        .catch(() => {
          if (!cancelled) setReady(true);
        });
    }
    load();
    const onAuthChanged = () => load();
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, [pathname]);

  const verified = Boolean(account?.handleVerified && account.rsiHandle);

  return (
    <div className="app-shell" data-testid="settings-page">
      <SiteNav active="settings" />
      <PageHeader
        title="Settings"
        description="Theme, app channel, default organisation, and beta access."
      />
      <AppearancePanel />
      {ready ? (
        <ChannelPanel
          betaAccess={betaAccess}
          betaAccessRevoked={betaAccessRevoked}
          betaRenewRequested={betaRenewRequested}
        />
      ) : null}
      {account && verified ? (
        <Panel
          headingId="settings-default-org-heading"
          title="Default organisation"
          description="Used by the header. -None- is personal."
          narrow
        >
          <DefaultOrgSettings
            account={account}
            orgsLoading={orgsLoading}
            orgsError={orgsError}
            onRefresh={onRefresh}
          />
        </Panel>
      ) : account ? (
        <Panel
          headingId="settings-default-org-heading"
          title="Default organisation"
          description="Used by the header. -None- is personal."
          narrow
        >
          <p className="form-hint">
            Verify your RSI handle on{" "}
            <Link href={hrefPath(paths.profile)}>Profile</Link> before choosing a default
            organisation.
          </p>
        </Panel>
      ) : null}
      {account ? (
        <BetaAccessUserPanel
          betaAccess={Boolean(account.betaAccess) || betaAccess}
          betaAccessRevoked={Boolean(account.betaAccessRevoked) || betaAccessRevoked}
          betaRenewRequested={Boolean(account.betaRenewRequested) || betaRenewRequested}
        />
      ) : null}
      {account?.isAppOwner ? (
        <BetaAccessOwnerPanel
          invites={betaInvites}
          grants={betaGrants}
          renewRequests={betaRenewRequests}
        />
      ) : null}
    </div>
  );
}
