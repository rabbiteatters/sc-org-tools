import { AccessDenied } from "@/components/access-denied";
import { normalizeOrgSid } from "@/lib/app-paths";
import { currentAccount } from "@/lib/auth/accounts";
import { accessOrgPath, syncSelectedOrgFromPath } from "@/lib/auth/org-access";
import type { ReactNode } from "react";

export type OrgRouteParams = Promise<{ org: string }>;

/**
 * Gate an org-scoped page. Returns Access Denied UI when the viewer may not
 * open this organisation; otherwise syncs selection and returns null.
 */
export async function gateOrgRoute(
  params: OrgRouteParams,
): Promise<{ sid: string } | { denied: ReactNode }> {
  const raw = (await params).org;
  const result = await accessOrgPath(raw);
  if (!result.ok) {
    return {
      denied: <AccessDenied orgSid={result.sid} reason={result.reason} />,
    };
  }
  const account = await currentAccount();
  if (account) {
    await syncSelectedOrgFromPath(result.sid, account.discord_id);
  }
  return { sid: result.sid };
}

export function parseOrgParam(org: string): string | null {
  return normalizeOrgSid(org);
}
