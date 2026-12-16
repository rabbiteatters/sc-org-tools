/**
 * Shared helper: read public RSI organisations for the verified landing handle.
 */
import {
  getLandingAuth,
  saveLandingOrgs,
  type LandingAuthState,
} from "@/preview/landing-auth";
import { fetchPreviewCitizenOrgs } from "@/preview/rsi-orgs";

export async function loadOrgsForVerifiedHandle(
  auth: LandingAuthState = getLandingAuth(),
): Promise<LandingAuthState> {
  if (!auth.handleVerified || !auth.rsiHandle) return auth;
  const result = await fetchPreviewCitizenOrgs(auth.rsiHandle, auth.orgSid);
  if (result.ok) return saveLandingOrgs(result.orgs, null);
  return saveLandingOrgs([], result.error);
}
