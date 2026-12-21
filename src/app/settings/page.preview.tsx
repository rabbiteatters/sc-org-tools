"use client";

import { useEffect, useState } from "react";
import { SettingsView } from "@/components/views/settings-view";
import type { AccountState } from "@/lib/auth/account-types";
import { accountStateFromLanding, getLandingAuth } from "@/preview/landing-auth";

function readState(): AccountState {
  return accountStateFromLanding(getLandingAuth());
}

export default function PreviewSettingsPage() {
  const [state, setState] = useState<AccountState>(() => readState());

  useEffect(() => {
    const reload = () => setState(readState());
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

  return <SettingsView account={state.account} />;
}
