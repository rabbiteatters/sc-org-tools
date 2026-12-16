"use client";

import { useEffect, useState, useTransition } from "react";
import { selectOrgAction } from "@/app/account-actions";
import type { AccountOrg } from "@/lib/auth/account-types";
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
 * Header control: Personal vs selected organisation.
 * Switching updates persisted selection and refreshes the page into that view.
 */
export function OrgSelector() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  const [verified, setVerified] = useState(false);
  const [orgs, setOrgs] = useState<AccountOrg[]>([]);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (PREVIEW) {
      const auth = getLandingAuth();
      // Show for verified Discord sessions, or any guest/personal unlock.
      setVerified(
        (auth.signedIn && auth.handleVerified) || auth.toolsUnlocked || Boolean(auth.orgSid),
      );
      setOrgs(auth.orgs ?? []);
      setValue(auth.orgSid ?? "");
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
        setValue(body.user?.selectedOrgSid ?? "");
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
          startTransition(async () => {
            if (PREVIEW) {
              setLandingOrgSid(next || null);
              router.refresh();
              return;
            }
            const data = new FormData();
            data.set("orgSid", next);
            await selectOrgAction(data);
            router.refresh();
          });
        }}
      >
        <option value="">Personal</option>
        {orgs.map((org) => (
          <option key={org.sid} value={org.sid}>
            {org.name ?? org.sid}
            {org.rank ? ` · ${org.rank}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
