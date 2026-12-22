"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { logoutAction } from "@/app/account-actions";
import { paths } from "@/lib/app-paths";
import { AUTH_CHANGED_EVENT, notifyAuthChanged } from "@/lib/auth/session-events";
import { displayName } from "@/lib/auth/display-name";
import { profilePictureSrc } from "@/lib/auth/profile-prefs";
import { hrefPath } from "@/lib/channel";
import { useRouter } from "@/lib/use-router";
import { accountStateFromLanding, getLandingAuth } from "@/preview/landing-auth";

type SessionSummary = {
  enabled: boolean;
  user: {
    username: string;
    avatarUrl: string | null;
    rsiAvatarUrl: string | null;
    avatarSource?: "rsi" | "discord";
    rsiHandle: string | null;
    handleVerified: boolean;
    orgMember: boolean;
  } | null;
};

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

function Avatar({ url, name }: { url: string | null; name: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="account-avatar" src={url} alt="" width={25} height={25} />;
  }
  return (
    <span className="account-avatar account-avatar-fallback" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function SignedInMenu({
  label,
  verified,
  avatarUrl,
}: {
  label: string;
  verified: boolean;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function signOut() {
    setOpen(false);
    startTransition(async () => {
      await logoutAction();
      notifyAuthChanged();
      router.push(paths.landing);
      router.refresh();
    });
  }

  return (
    <div
      className="account-menu"
      ref={rootRef}
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        className="account-chip"
        data-testid="account-menu"
        data-state={verified ? "verified" : "unverified"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Avatar url={avatarUrl} name={label} />
        <span data-testid="account-menu-name">{label}</span>
        <span className="account-menu-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <ul
          id={menuId}
          className="account-menu-dropdown"
          role="menu"
          aria-label="Account"
        >
          <li role="none">
            {/* Hard navigation + hrefPath so /beta basePath always lands on the real page. */}
            <a
              href={hrefPath(paths.profile)}
              role="menuitem"
              className="account-menu-item"
              data-testid="account-menu-profile"
              onClick={() => setOpen(false)}
            >
              Profile
            </a>
          </li>
          <li role="none">
            <a
              href={hrefPath(paths.settings)}
              role="menuitem"
              className="account-menu-item"
              data-testid="account-menu-settings"
              onClick={() => setOpen(false)}
            >
              Settings
            </a>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="account-menu-item account-menu-item-danger"
              data-testid="account-menu-logout"
              disabled={pending}
              onClick={signOut}
            >
              {pending ? "Signing out…" : "Log out"}
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

/** Login button or signed-in account dropdown in the site header. */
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
      fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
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
    const state = accountStateFromLanding(auth);
    const avatarUrl = state.account
      ? profilePictureSrc({ ...state.account, avatarSource: auth.avatarSource })
      : null;
    return (
      <SignedInMenu label={label} verified={verified} avatarUrl={avatarUrl} />
    );
  }
  if (session === null) {
    return (
      <a
        href={hrefPath(paths.discordLogin(paths.profile))}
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
        href={hrefPath(paths.discordLogin(paths.profile))}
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
  const avatarUrl = profilePictureSrc({
    avatarSource: user.avatarSource,
    avatarUrl: user.avatarUrl,
    rsiAvatarUrl: user.rsiAvatarUrl,
    handleVerified: user.handleVerified,
    rsiHandle: user.rsiHandle,
  });
  return (
    <SignedInMenu label={label} verified={verified} avatarUrl={avatarUrl} />
  );
}
