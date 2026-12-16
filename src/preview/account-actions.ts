import { SID_PATTERN } from "@/lib/rsi/parse";
import {
  claimLandingHandle,
  getLandingAuth,
  invalidateLandingOrgs,
  setLandingOrgSid,
  signOutLandingDemo,
  unlinkHandle,
  verifyLandingHandle,
  type LandingAuthResult,
} from "@/preview/landing-auth";
import { loadOrgsForVerifiedHandle } from "@/preview/load-orgs";
import { orgCheckFromList } from "@/preview/org-cache";

export type ActionResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

function fromLanding(result: LandingAuthResult): ActionResult {
  return result.ok
    ? { ok: true, notice: result.notice }
    : { ok: false, error: result.error };
}

export async function startHandleClaimAction(formData?: FormData): Promise<ActionResult> {
  return fromLanding(claimLandingHandle(String(formData?.get("handle") ?? "")));
}

export async function verifyHandleAction(formData?: FormData): Promise<ActionResult> {
  void formData;
  const verified = verifyLandingHandle();
  if (!verified.ok) return fromLanding(verified);
  const loaded = await loadOrgsForVerifiedHandle(verified.state, { force: false });
  const check = orgCheckFromList(loaded.orgs, loaded.orgSid);
  const notice = loaded.orgsError
    ? `${verified.notice} ${loaded.orgsError}`
    : check.orgStatus === "member" && loaded.orgSid
      ? `${verified.notice} Member of ${loaded.orgSid}${check.orgRank ? ` · ${check.orgRank}` : ""}.`
      : loaded.orgs.length
        ? `${verified.notice} ${loaded.orgs.length} organisation${loaded.orgs.length === 1 ? "" : "s"} loaded from RSI.`
        : verified.notice;
  return { ok: true, notice };
}

export async function recheckOrgAction(formData?: FormData): Promise<ActionResult> {
  const current = getLandingAuth();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first." };
  }
  if (!current.handleVerified || !current.rsiHandle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const nextSid = String(formData?.get("orgSid") ?? current.orgSid ?? "")
    .trim()
    .toUpperCase();
  if (nextSid && !SID_PATTERN.test(nextSid)) {
    return { ok: false, error: "Enter a valid organisation SID to re-check." };
  }
  setLandingOrgSid(nextSid || null);
  invalidateLandingOrgs();
  const loaded = await loadOrgsForVerifiedHandle(getLandingAuth(), { force: true });
  if (loaded.orgsError) {
    return { ok: false, error: loaded.orgsError };
  }
  const check = orgCheckFromList(loaded.orgs, loaded.orgSid);
  if (loaded.orgSid) {
    return {
      ok: true,
      notice: check.orgMember
        ? `Confirmed: ${loaded.rsiHandle} is a member of ${loaded.orgSid}${check.orgRank ? ` · ${check.orgRank}` : ""}.`
        : `Confirmed: ${loaded.rsiHandle} is not listed in ${loaded.orgSid} on RSI.`,
    };
  }
  return {
    ok: true,
    notice: loaded.orgs.length
      ? `Confirmed: ${loaded.rsiHandle} — ${loaded.orgs.length} organisation${loaded.orgs.length === 1 ? "" : "s"} cached from RSI.`
      : `Confirmed: ${loaded.rsiHandle} is still verified (no public orgs on RSI).`,
  };
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return fromLanding(unlinkHandle());
}

export async function logoutAction(): Promise<ActionResult> {
  return fromLanding(signOutLandingDemo());
}
