"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { paths } from "@/lib/app-paths";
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
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    if (PREVIEW) {
      setPreviewReady(true);
      return;
    }
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: SessionSummary | null) => {
        if (!cancelled) setSession(body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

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
    const label =
      auth.handleVerified && auth.rsiHandle ? auth.rsiHandle : auth.username;
    const verified = auth.handleVerified && Boolean(auth.orgSid);
    return (
      <Link
        href={paths.account}
        className="account-chip"
        data-testid="account-menu"
        data-state={verified ? "verified" : "unverified"}
      >
        <Avatar url={null} name={label} />
        <span>{label}</span>
        <span className={verified ? "badge badge-accent" : "badge badge-warning"}>
          {verified ? "Org member" : "Unverified"}
        </span>
      </Link>
    );
  }
  if (!session?.enabled) return null;
  if (!session.user) {
    return (
      <a
        href={paths.discordLogin(paths.account)}
        className="btn-secondary account-login"
        data-testid="discord-login"
      >
        Sign in with Discord
      </a>
    );
  }
  const { user } = session;
  const verified = user.handleVerified && user.orgMember;
  return (
    <Link
      href={paths.account}
      className="account-chip"
      data-testid="account-menu"
      data-state={verified ? "verified" : "unverified"}
    >
      <Avatar url={user.avatarUrl} name={user.username} />
      <span>{user.rsiHandle && user.handleVerified ? user.rsiHandle : user.username}</span>
      <span className={verified ? "badge badge-accent" : "badge badge-warning"}>
        {verified ? "Org member" : "Unverified"}
      </span>
    </Link>
  );
}
