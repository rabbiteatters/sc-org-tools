/**
 * Load + cache public RSI organisations for the verified landing handle.
 * Cache is per handle in landing localStorage (see landing-auth).
 */
import {
  getLandingAuth,
  saveLandingOrgs,
  type LandingAuthState,
} from "@/preview/landing-auth";
import { orgCacheIsFresh } from "@/preview/org-cache";
import { fetchPreviewCitizenOrgs } from "@/preview/rsi-orgs";

export { orgCacheIsFresh, orgCheckFromList, ORGS_CACHE_TTL_MS, ORGS_ERROR_TTL_MS } from "@/preview/org-cache";

export async function loadOrgsForVerifiedHandle(
  auth: LandingAuthState = getLandingAuth(),
  options: { force?: boolean } = {},
): Promise<LandingAuthState> {
  if (!auth.handleVerified || !auth.rsiHandle) return auth;
  if (!options.force && orgCacheIsFresh(auth)) return getLandingAuth();

  const result = await fetchPreviewCitizenOrgs(auth.rsiHandle, auth.orgSid);
  if (result.ok) return saveLandingOrgs(result.orgs, null, auth.rsiHandle);
  return saveLandingOrgs([], result.error, auth.rsiHandle);
}
