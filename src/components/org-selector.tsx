"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { selectOrgAction } from "@/app/account-actions";
import { RankDisplay } from "@/components/rank-display";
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
 * Org picker for the header top-right row (rank left of select).
 * Hidden in personal (unprefixed) view.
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
      fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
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

  const rankLabel = activeOrg?.rank?.trim() || null;

  if (!ready || !verified || !pathOrg || orgs.length === 0) return null;

  return (
    <div className="org-selector" data-testid="top-org-selector">
      {rankLabel ? (
        <div
          className="org-rank-card"
          data-testid="top-org-rank"
          title={`Your rank in ${value}`}
        >
          <span className="org-rank-card-label">Rank</span>
          <RankDisplay
            rank={rankLabel}
            allRanks={orgs.map((org) => org.rank).filter((r): r is string => Boolean(r))}
            className="org-rank-card-value"
          />
        </div>
      ) : null}
      <label className="org-selector-label">
        <span className="sr-only">Organisation</span>
        <select
          className="account-org-select org-selector-select"
          value={value}
          disabled={pending}
          aria-label="Organisation"
          onChange={(event) => {
            const next = event.target.value;
            if (!next) return;
            setValue(next);
            const target = switchViewPath(pathname, next);
            startTransition(async () => {
              if (PREVIEW) {
                setLandingOrgSid(next);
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
          {orgs.map((org) => (
            <option key={org.sid} value={org.sid}>
              {org.name ?? org.sid}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
