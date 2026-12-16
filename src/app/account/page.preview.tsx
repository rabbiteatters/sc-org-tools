"use client";

import { useEffect, useState } from "react";
import { AccountView } from "@/components/views/account-view";
import type { AccountState } from "@/lib/auth/account-types";
import {
  accountStateFromLanding,
  getLandingAuth,
} from "@/preview/landing-auth";

const EMPTY: AccountState = {
  enabled: true,
  missing: [],
  guildRequired: false,
  orgSid: null,
  account: null,
  demo: true,
};

export default function PreviewAccountPage() {
  const [state, setState] = useState<AccountState>(EMPTY);

  const reload = () => setState(accountStateFromLanding(getLandingAuth()));

  useEffect(() => {
    reload();
  }, []);

  return <AccountView state={state} onRefresh={reload} />;
}
