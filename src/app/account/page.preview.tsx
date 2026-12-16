"use client";

import { useEffect, useState } from "react";
import { AccountView } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import {
  accountStateFromLanding,
  getLandingAuth,
} from "@/preview/landing-auth";

function readState(): AccountState {
  return accountStateFromLanding(getLandingAuth());
}

export default function PreviewAccountPage() {
  const [state, setState] = useState<AccountState>(readState);

  const reload = () => setState(readState());

  useEffect(() => {
    reload();
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== "sc-org-preview-landing-auth-v1") return;
      reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", reload);
    };
  }, []);

  return <AccountView state={state} onRefresh={reload} />;
}
