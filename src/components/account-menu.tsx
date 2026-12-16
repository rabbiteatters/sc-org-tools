"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { paths } from "@/lib/app-paths";
import { AUTH_CHANGED_EVENT } from "@/lib/auth/session-events";
import { displayName } from "@/lib/auth/display-name";
import { getLandingAuth } from "@/preview/landing-auth";

type SessionSummary = {
  enabled: boolean;
  user: {
    username: string;
    avatarUrl: string | null;
    rsiHandle: string | null;
    handleVerified: boolean;
    orgMember: boolean;
  } | null;
};

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

function Avatar({ url, name }: { url: string | null; name: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="account-avatar" src={url} alt="" width={20} height={20} />;
  }
  return (
    <span className="account-avatar account-avatar-fallback" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Login button or signed-in chip in the site header. */
export function AccountMenu() {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    if (PREVIEW) {
      setPreviewReady(true);
      return;
    }
    let cancelled = false;
    function load() {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: SessionSummary | null) => {
          if (!cancelled) setSession(body);
        })
        .catch(() => undefined);
    }
    load();
    const onAuthChanged = () => load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    window.addEventListener("focus", onAuthChanged);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
      window.removeEventListener("focus", onAuthChanged);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  if (PREVIEW) {
    if (!previewReady) return null;
    const auth = getLandingAuth();
    if (!auth.signedIn) {
      return (
        <Link
          href={paths.landing}
          className="btn-secondary account-login"
          data-testid="account-menu"
          data-state="signed-out"
        >
          Sign in
        </Link>
      );
    }
    const label = displayName({
      rsiHandle: auth.rsiHandle,
      fallback: "Account",
    });
    const verified = auth.handleVerified && Boolean(auth.rsiHandle);
    return (
      <Link
        href={paths.profile}
        className="account-chip"
        data-testid="account-menu"
        data-state={verified ? "verified" : "unverified"}
      >
        <Avatar url={null} name={label} />
        <span data-testid="account-menu-name">{label}</span>
        <span className={verified ? "badge badge-accent" : "badge badge-warning"}>
          {verified ? "Verified" : "Unverified"}
        </span>
      </Link>
    );
  }
  // While the session probe is in flight, still expose the login control so
  // e2e and first paint are not empty (enabled defaults to on after hydrate).
  if (session === null) {
    return (
      <a
        href={paths.discordLogin(paths.profile)}
        className="btn-secondary account-login"
        data-testid="discord-login"
      >
        Sign in with Discord
      </a>
    );
  }
  if (!session.enabled) return null;
  if (!session.user) {
    return (
      <a
        href={paths.discordLogin(paths.profile)}
        className="btn-secondary account-login"
        data-testid="discord-login"
      >
        Sign in with Discord
      </a>
    );
  }
  const { user } = session;
  const label = displayName({
    rsiHandle: user.rsiHandle,
    fallback: "Profile",
  });
  const verified = user.handleVerified && Boolean(user.rsiHandle);
  const badge = !verified ? "Unverified" : user.orgMember ? "Org member" : "Verified";
  return (
    <Link
      href={paths.profile}
      className="account-chip"
      data-testid="account-menu"
      data-state={verified ? "verified" : "unverified"}
    >
      <Avatar url={user.avatarUrl} name={label} />
      <span data-testid="account-menu-name">{label}</span>
      <span className={verified ? "badge badge-accent" : "badge badge-warning"}>
        {badge}
      </span>
    </Link>
  );
}
