"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { selectOrgAction } from "@/app/account-actions";
import type { AccountOrg } from "@/lib/auth/account-types";
import { orgSidFromPathname, switchViewPath } from "@/lib/app-paths";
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
 * Switching persists selection and navigates to `/{ORG}/…` or personal paths.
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
      if (!pathOrg) setValue(auth.orgSid ?? "");
      setReady(true);
      return;
    }
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: SessionOrgPayload | null) => {
        if (cancelled || !body) return;
        setVerified(Boolean(body.user?.handleVerified));
        setOrgs(body.user?.orgs ?? []);
        if (!pathOrg) setValue(body.user?.selectedOrgSid ?? "");
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pathOrg]);

  if (!ready || !verified) return null;

  return (
    <label className="org-selector" data-testid="top-org-selector">
      <span className="sr-only">View mode</span>
      <select
        className="account-org-select org-selector-select"
        value={value}
        disabled={pending}
        aria-label="Personal or organisation view"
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
        <option value="">Personal</option>
        {orgs.map((org) => (
          <option key={org.sid} value={org.sid}>
            {org.name ?? org.sid}
            {org.configured ? " · set up" : " · not set up"}
            {org.rank ? ` · ${org.rank}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
