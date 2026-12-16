"use client";

import { useEffect, useState } from "react";
import { AccountView } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import {
  accountStateFromLanding,
  getLandingAuth,
  saveLandingOrgs,
} from "@/preview/landing-auth";
import { fetchPreviewCitizenOrgs } from "@/preview/rsi-orgs";

function readState(extra: Partial<AccountState> = {}): AccountState {
  return { ...accountStateFromLanding(getLandingAuth()), ...extra };
}

export default function PreviewAccountPage() {
  const [state, setState] = useState<AccountState>(() => readState());

  const reload = (extra: Partial<AccountState> = {}) => setState(readState(extra));

  useEffect(() => {
    reload();
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== "sc-org-preview-landing-auth-v1") return;
      reload();
    };
    const onFocus = () => reload();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    const auth = getLandingAuth();
    if (!auth.signedIn || !auth.handleVerified || !auth.rsiHandle) return;
    // Only auto-fetch once per verify; re-check / onRefresh forces another load.
    if (auth.orgsFetchedAt) return;

    let cancelled = false;
    reload({ orgsLoading: true, orgsError: null });
    void fetchPreviewCitizenOrgs(auth.rsiHandle, auth.orgSid).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        saveLandingOrgs(result.orgs, null);
      } else {
        saveLandingOrgs([], result.error);
      }
      reload({ orgsLoading: false });
    });
    return () => {
      cancelled = true;
    };
  }, [state.account?.rsiHandle, state.account?.handleVerified]);

  return (
    <AccountView
      state={state}
      onRefresh={() => {
        const auth = getLandingAuth();
        if (!auth.handleVerified || !auth.rsiHandle) {
          reload();
          return;
        }
        reload({ orgsLoading: true, orgsError: null });
        void fetchPreviewCitizenOrgs(auth.rsiHandle, auth.orgSid).then((result) => {
          if (result.ok) saveLandingOrgs(result.orgs, null);
          else saveLandingOrgs([], result.error);
          reload({ orgsLoading: false });
        });
      }}
    />
  );
}
