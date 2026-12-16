"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { selectOrgAction } from "@/app/account-actions";
import type { AccountOrg } from "@/lib/auth/account-types";
import { orgSidFromPathname, switchViewPath } from "@/lib/app-paths";
import { AUTH_CHANGED_EVENT } from "@/lib/auth/session-events";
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
 * Header control: Personal vs organisation.
 * URL is the source of truth; changing the select navigates and persists.
 */
export function OrgSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [orgs, setOrgs] = useState<AccountOrg[]>([]);
  const pathOrg = orgSidFromPathname(pathname);
  const [value, setValue] = useState(pathOrg ?? "");

  useEffect(() => {
    // Always mirror the URL (Personal when unprefixed).
    setValue(pathOrg ?? "");
  }, [pathOrg]);

  useEffect(() => {
    if (PREVIEW) {
      const auth = getLandingAuth();
      setVerified(
        (auth.signedIn && auth.handleVerified) || auth.toolsUnlocked || Boolean(auth.orgSid),
      );
      setOrgs(auth.orgs ?? []);
      setReady(true);
      return;
    }
    let cancelled = false;
    function load() {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: SessionOrgPayload | null) => {
          if (cancelled || !body) return;
          setVerified(Boolean(body.user?.handleVerified));
          setOrgs(body.user?.orgs ?? []);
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

  const activeOrg = useMemo(() => {
    if (!value) return null;
    return (
      orgs.find((org) => org.sid.toUpperCase() === value.toUpperCase()) ?? null
    );
  }, [orgs, value]);

  const rankLabel = value ? (activeOrg?.rank?.trim() || "N/A") : "personal";
  const personal = !value;

  if (!ready || !verified) return null;

  return (
    <div className="org-selector" data-testid="top-org-selector">
      <label className="org-selector-label">
        <span className="sr-only">Organisation view</span>
        <select
          className="account-org-select org-selector-select"
          value={value}
          disabled={pending}
          aria-label="Organisation view (empty for personal)"
          onChange={(event) => {
            const next = event.target.value;
            setValue(next);
            const target = switchViewPath(pathname, next || null);
            startTransition(async () => {
              if (PREVIEW) {
                setLandingOrgSid(next || null);
                router.push(target);
                return;
              }
              const data = new FormData();
              data.set("orgSid", next);
              await selectOrgAction(data);
              router.push(target);
            });
          }}
        >
          <option value="">- none -</option>
          {orgs.map((org) => (
            <option key={org.sid} value={org.sid}>
              {org.name ?? org.sid}
            </option>
          ))}
        </select>
      </label>
      <div
        className={
          personal ? "org-rank-card org-rank-card-muted" : "org-rank-card"
        }
        data-testid="top-org-rank"
        data-personal={personal ? "true" : "false"}
        title={personal ? "Personal view" : `Your rank in ${value}`}
      >
        <span className="org-rank-card-label">Rank</span>
        <span className="org-rank-card-value">{rankLabel}</span>
      </div>
    </div>
  );
}
