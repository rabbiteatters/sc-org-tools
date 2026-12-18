"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { selectOrgAction } from "@/app/account-actions";
import type { AccountOrg } from "@/lib/auth/account-types";
import { orgSidFromPathname, switchViewPath } from "@/lib/app-paths";
import { AUTH_CHANGED_EVENT } from "@/lib/auth/session-events";
import { hrefPath } from "@/lib/channel";
import { useRouter } from "@/lib/use-router";
import { getLandingAuth, setLandingOrgSid } from "@/preview/landing-auth";

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

type SessionOrgPayload = {
  enabled: boolean;
  user: {
    handleVerified: boolean;
    selectedOrgSid: string | null;
    orgs: AccountOrg[];
  } | null;
};

/**
 * Header Personal / Org mode switch (immediately right of the brand).
 * URL prefix is the source of truth.
 */
export function ViewModeToggle() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [orgs, setOrgs] = useState<AccountOrg[]>([]);
  const [selectedOrgSid, setSelectedOrgSid] = useState<string | null>(null);
  const pathOrg = orgSidFromPathname(pathname);
  const orgMode = Boolean(pathOrg);

  useEffect(() => {
    if (PREVIEW) {
      const auth = getLandingAuth();
      setVerified(
        (auth.signedIn && auth.handleVerified) || auth.toolsUnlocked || Boolean(auth.orgSid),
      );
      setOrgs(auth.orgs ?? []);
      setSelectedOrgSid(auth.orgSid ?? auth.orgs?.[0]?.sid ?? null);
      setReady(true);
      return;
    }
    let cancelled = false;
    function load() {
      fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: SessionOrgPayload | null) => {
          if (cancelled || !body) return;
          setVerified(Boolean(body.user?.handleVerified));
          setOrgs(body.user?.orgs ?? []);
          setSelectedOrgSid(body.user?.selectedOrgSid ?? body.user?.orgs?.[0]?.sid ?? null);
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
  }, [pathOrg]);

  if (!ready || !verified) return null;

  function go(nextOrgSid: string | null) {
    const target = switchViewPath(pathname, nextOrgSid);
    startTransition(async () => {
      if (PREVIEW) {
        setLandingOrgSid(nextOrgSid);
        router.push(target);
        return;
      }
      const data = new FormData();
      data.set("orgSid", nextOrgSid ?? "");
      await selectOrgAction(data);
      router.push(target);
    });
  }

  return (
    <div
      className="view-mode-toggle"
      data-testid="view-mode-toggle"
      role="group"
      aria-label="Personal or organisation view"
    >
      <button
        type="button"
        className={orgMode ? "view-mode-btn" : "view-mode-btn active"}
        data-testid="view-mode-personal"
        disabled={pending || !orgMode}
        aria-pressed={!orgMode}
        onClick={() => go(null)}
      >
        Personal
      </button>
      <button
        type="button"
        className={orgMode ? "view-mode-btn active" : "view-mode-btn"}
        data-testid="view-mode-org"
        disabled={pending || orgMode || orgs.length === 0}
        aria-pressed={orgMode}
        onClick={() => {
          const sid =
            pathOrg ??
            selectedOrgSid ??
            orgs[0]?.sid ??
            null;
          if (!sid) return;
          go(sid);
        }}
      >
        Org
      </button>
    </div>
  );
}
