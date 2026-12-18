import type { AccountOrg, OrgStatus } from "@/lib/auth/account-types";
import type { LandingAuthState } from "@/preview/landing-auth";

/** Keep a successful org list for this long before auto-refresh. */
export const ORGS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Keep a failed fetch briefly so we do not hammer RSI. */
export const ORGS_ERROR_TTL_MS = 5 * 60 * 1000;

export function orgCacheIsFresh(
  auth: LandingAuthState,
  now = Date.now(),
): boolean {
  if (!auth.handleVerified || !auth.rsiHandle || !auth.orgsFetchedAt) return false;
  if (auth.orgsHandle?.toLowerCase() !== auth.rsiHandle.toLowerCase()) return false;
  const age = now - new Date(auth.orgsFetchedAt).getTime();
  if (Number.isNaN(age) || age < 0) return false;
  if (auth.orgsError) return age < ORGS_ERROR_TTL_MS;
  return age < ORGS_CACHE_TTL_MS;
}

/** Membership from the cached org list (+ optional configured / guest SID). */
export function orgCheckFromList(
  orgs: AccountOrg[],
  configuredSid: string | null,
): {
  orgMember: boolean;
  orgStatus: OrgStatus | null;
  orgRank: string | null;
} {
  if (!orgs.length) {
    return { orgMember: false, orgStatus: null, orgRank: null };
  }
  const sid = configuredSid?.trim().toUpperCase() || null;
  if (sid) {
    const hit = orgs.find((org) => org.sid.toUpperCase() === sid);
    return {
      orgMember: Boolean(hit),
      orgStatus: hit ? "member" : "not_member",
      orgRank: hit?.rank ?? null,
    };
  }
  const main = orgs.find((org) => org.main) ?? orgs[0];
  return {
    orgMember: true,
    orgStatus: "member",
    orgRank: main?.rank ?? null,
  };
}
