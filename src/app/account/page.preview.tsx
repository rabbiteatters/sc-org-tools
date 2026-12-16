"use client";

import { useEffect, useState } from "react";
import { AccountView } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import {
  accountStateFromLanding,
  getLandingAuth,
} from "@/preview/landing-auth";
import { loadOrgsForVerifiedHandle } from "@/preview/load-orgs";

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
    // Re-check clears orgsFetchedAt; otherwise load once per verify.
    if (auth.orgsFetchedAt) return;

    let cancelled = false;
    reload({ orgsLoading: true, orgsError: null });
    void loadOrgsForVerifiedHandle(auth).then(() => {
      if (!cancelled) reload({ orgsLoading: false });
    });
    return () => {
      cancelled = true;
    };
  }, [state.account?.rsiHandle, state.account?.handleVerified, state.account?.orgCheckedAt]);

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
        void loadOrgsForVerifiedHandle({ ...auth, orgsFetchedAt: null }).then(() => {
          reload({ orgsLoading: false });
        });
      }}
    />
  );
}
