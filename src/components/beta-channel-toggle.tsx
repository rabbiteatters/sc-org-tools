"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AUTH_CHANGED_EVENT } from "@/lib/auth/session-events";
import { betaHref, hrefPath, isBetaChannel, prodHref } from "@/lib/channel";

type SessionPayload = {
  enabled: boolean;
  user: { betaAccess?: boolean } | null;
};

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

/**
 * Switches between stable `/` and `/beta` when the signed-in user has beta
 * access (app owner or redeemed invite). Used on Settings (and optionally elsewhere).
 */
export function BetaChannelToggle({
  layout = "compact",
}: {
  /** `settings` = labeled Stable/Beta pair; `compact` = single toggle link. */
  layout?: "compact" | "settings";
} = {}) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const onBeta = isBetaChannel();

  useEffect(() => {
    if (PREVIEW) {
      setReady(true);
      setAllowed(false);
      return;
    }
    let cancelled = false;
    function load() {
      fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: SessionPayload | null) => {
          if (cancelled || !body) return;
          setAllowed(Boolean(body.user?.betaAccess));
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

  if (!ready || !allowed) return null;

  const stableHref = prodHref(pathname || "/");
  const betaPath = betaHref(pathname || "/");
  const title = onBeta ? "Open the stable build" : "Open the beta test build";

  if (layout === "settings") {
    return (
      <div
        className="settings-channel-toggle"
        data-testid="beta-channel-toggle"
        data-channel={onBeta ? "beta" : "prod"}
        role="group"
        aria-label="App channel"
      >
        <a
          href={stableHref}
          className={
            onBeta
              ? "btn-secondary settings-choice"
              : "btn-secondary settings-choice active"
          }
          data-testid="settings-channel-stable"
          aria-current={!onBeta ? "true" : undefined}
          title="Open the stable build"
        >
          Stable
        </a>
        <a
          href={betaPath}
          className={
            onBeta
              ? "btn-secondary settings-choice active"
              : "btn-secondary settings-choice"
          }
          data-testid="settings-channel-beta"
          aria-current={onBeta ? "true" : undefined}
          title="Open the beta test build"
        >
          Beta
        </a>
      </div>
    );
  }

  const target = onBeta ? stableHref : betaPath;
  const label = onBeta ? "Stable" : "Beta";

  return (
    <a
      href={target}
      className={onBeta ? "beta-channel-toggle active" : "beta-channel-toggle"}
      data-testid="beta-channel-toggle"
      data-channel={onBeta ? "beta" : "prod"}
      title={title}
      aria-label={title}
    >
      {label}
    </a>
  );
}
