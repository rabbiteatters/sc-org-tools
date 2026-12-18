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
const NONE_VALUE = "";

type SessionOrgPayload = {
  enabled: boolean;
  user: {
    handleVerified: boolean;
    selectedOrgSid: string | null;
    orgs: AccountOrg[];
  } | null;
};

/**
 * Merged header control: left shows Personal or org Rank; right is the org
 * dropdown with -None- to return to personal view. URL prefix is source of truth.
 */
export function ViewOrgControl() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [orgs, setOrgs] = useState<AccountOrg[]>([]);
  const pathOrg = orgSidFromPathname(pathname);
  const [value, setValue] = useState(pathOrg ?? NONE_VALUE);

  useEffect(() => {
    setValue(pathOrg ?? NONE_VALUE);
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

  const orgMode = Boolean(pathOrg);
  const rankLabel = activeOrg?.rank?.trim() || null;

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
      className="view-org-control"
      data-testid="view-org-control"
      data-view={orgMode ? "org" : "personal"}
      role="group"
      aria-label="Personal or organisation view"
    >
      <div
        className={
          orgMode ? "view-org-control-display" : "view-org-control-display active"
        }
        data-testid="view-mode-personal"
        data-active={!orgMode ? "true" : "false"}
        title={orgMode ? (rankLabel ? `Your rank in ${pathOrg}` : "Organisation view") : "Personal view"}
      >
        {orgMode ? (
          <>
            <span className="view-org-control-kicker">Rank</span>
            <RankDisplay
              rank={rankLabel}
              allRanks={orgs.map((org) => org.rank).filter((r): r is string => Boolean(r))}
              empty="—"
              className="view-org-control-rank"
              testId="top-org-rank"
            />
          </>
        ) : (
          <>
            <span className="view-org-control-kicker">View</span>
            <span className="view-org-control-personal-label">Personal</span>
          </>
        )}
      </div>

      <label className="view-org-control-select-wrap">
        <span className="sr-only">Organisation</span>
        <select
          className={
            orgMode
              ? "view-org-control-select active"
              : "view-org-control-select"
          }
          value={value}
          disabled={pending || orgs.length === 0}
          aria-label="Organisation"
          data-testid="top-org-selector"
          onChange={(event) => {
            const next = event.target.value;
            setValue(next);
            go(next ? next : null);
          }}
        >
          <option value={NONE_VALUE}>-None-</option>
          {pathOrg &&
          !orgs.some((org) => org.sid.toUpperCase() === pathOrg.toUpperCase()) ? (
            <option value={pathOrg}>{pathOrg}</option>
          ) : null}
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
