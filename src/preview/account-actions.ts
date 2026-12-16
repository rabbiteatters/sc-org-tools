import { SID_PATTERN } from "@/lib/rsi/parse";
import type { RankPermissionRow } from "@/lib/auth/org-permissions";
import {
  claimLandingHandle,
  getLandingAuth,
  initLandingOrg,
  invalidateLandingOrgs,
  saveLandingRankPermissions,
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

export async function selectOrgAction(formData: FormData): Promise<ActionResult> {
  const current = getLandingAuth();
  if (!current.signedIn) return { ok: false, error: "Sign in with Discord first." };
  if (!current.handleVerified || !current.rsiHandle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const sid = String(formData.get("orgSid") ?? "")
    .trim()
    .toUpperCase();
  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Choose a valid organisation SID." };
  }
  const hit = current.orgs.find((org) => org.sid.toUpperCase() === sid);
  if (!hit) {
    return {
      ok: false,
      error: `${current.rsiHandle} is not listed in ${sid} on RSI.`,
    };
  }
  setLandingOrgSid(sid);
  const appOrg = current.appOrgs[sid];
  return {
    ok: true,
    notice: appOrg
      ? `Selected ${sid}${hit.rank ? ` · ${hit.rank}` : ""}.`
      : `Selected ${sid}${hit.rank ? ` · ${hit.rank}` : ""}. Initialize it to load members and ranks.`,
  };
}

export async function initOrgAction(): Promise<ActionResult> {
  const current = getLandingAuth();
  if (!current.signedIn) return { ok: false, error: "Sign in with Discord first." };
  if (!current.handleVerified || !current.rsiHandle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const sid = current.orgSid?.trim().toUpperCase();
  if (!sid) return { ok: false, error: "Select an organisation first." };
  const hit = current.orgs.find((org) => org.sid.toUpperCase() === sid);
  if (!hit) {
    return { ok: false, error: `You must be a member of ${sid} to initialize it.` };
  }
  // Preview: seed from the signed-in handle plus placeholder ranks from the list.
  return fromLanding(
    initLandingOrg(
      sid,
      [
        {
          rsiHandle: current.rsiHandle,
          rank: hit.rank ?? "Member",
          main: hit.main,
        },
        // Include a Director so leader permissions UI can be exercised in preview.
        { rsiHandle: "Org_Director", rank: "Director", main: true },
        { rsiHandle: "Org_Officer", rank: "Officer", main: false },
        { rsiHandle: "Org_Recruit", rank: "Recruit", main: false },
      ],
      hit.name,
    ),
  );
}

export async function saveRankPermissionsAction(formData: FormData): Promise<ActionResult> {
  const current = getLandingAuth();
  const sid = current.orgSid?.trim().toUpperCase();
  if (!sid) return { ok: false, error: "Select an organisation first." };
  let ranks: RankPermissionRow[] = [];
  try {
    ranks = JSON.parse(String(formData.get("ranks") ?? "")) as RankPermissionRow[];
  } catch {
    return { ok: false, error: "Invalid rank permissions payload." };
  }
  return fromLanding(saveLandingRankPermissions(sid, ranks));
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return fromLanding(unlinkHandle());
}

export async function logoutAction(): Promise<ActionResult> {
  return fromLanding(signOutLandingDemo());
}
