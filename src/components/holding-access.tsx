"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { OPEN_ACCESS, type HoldingAccess } from "@/lib/auth/account-types";
import { paths } from "@/lib/app-paths";

const HoldingAccessContext = createContext<HoldingAccess>(OPEN_ACCESS);

export function HoldingAccessProvider({
  access,
  children,
}: {
  access: HoldingAccess;
  children: ReactNode;
}) {
  return (
    <HoldingAccessContext.Provider value={access}>{children}</HoldingAccessContext.Provider>
  );
}

export function useHoldingAccess(): HoldingAccess {
  return useContext(HoldingAccessContext);
}

/** Shown above storage when holder / share controls are locked. */
export function HoldingAccessNotice() {
  const access = useHoldingAccess();
  if (access.canManage) return null;
  return (
    <p className="access-note" role="status" data-testid="holding-access-note">
      <span className="badge badge-warning">Read only</span>
      {access.reason} <Link href={paths.account}>Account</Link>
    </p>
  );
}
