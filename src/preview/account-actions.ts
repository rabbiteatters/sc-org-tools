import { SID_PATTERN } from "@/lib/rsi/parse";
import {
  isTopTwoOrgRank,
  type RankPermissionRow,
} from "@/lib/auth/org-permissions";
import {
  claimLandingHandle,
  getLandingAuth,
  initLandingOrg,
  invalidateLandingOrgs,
  saveLandingRankPermissions,
  setLandingAvatarSource,
  setLandingOrgSid,
  setLandingProfileField,
  setLandingProfileVisibility,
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
  if (!sid) {
    setLandingOrgSid(null);
    return { ok: true, notice: "Switched to personal mode." };
  }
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
      ? `Org view: ${sid}${hit.rank ? ` · ${hit.rank}` : ""}.`
      : `Org view: ${sid}${hit.rank ? ` · ${hit.rank}` : ""}. Initialize it to load members and ranks.`,
  };
}

export async function initOrgAction(formData?: FormData): Promise<ActionResult> {
  const current = getLandingAuth();
  if (!current.signedIn) return { ok: false, error: "Sign in with Discord first." };
  if (!current.handleVerified || !current.rsiHandle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const fromForm = formData ? String(formData.get("orgSid") ?? "").trim().toUpperCase() : "";
  const sid = fromForm || current.orgSid?.trim().toUpperCase() || "";
  if (!sid) return { ok: false, error: "Select an organisation first." };
  const hit = current.orgs.find((org) => org.sid.toUpperCase() === sid);
  if (!hit) {
    return { ok: false, error: `You must be a member of ${sid} to initialize it.` };
  }
  const existing = current.appOrgs?.[sid];
  if (existing) {
    const rankNames = existing.rankPermissions.map((row) => row.rank);
    if (!isTopTwoOrgRank(hit.rank, rankNames)) {
      return {
        ok: false,
        error: "Only the highest two ranks (or the app owner) can re-sync org configuration.",
      };
    }
  }
  // First-time init: any member listed on the preview org list may bootstrap.
  if (current.orgSid?.toUpperCase() !== sid) {
    setLandingOrgSid(sid);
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

export async function setAvatarSourceAction(formData: FormData): Promise<ActionResult> {
  return fromLanding(setLandingAvatarSource(String(formData.get("avatarSource") ?? "")));
}

export async function setProfileVisibilityAction(formData: FormData): Promise<ActionResult> {
  return fromLanding(setLandingProfileVisibility(String(formData.get("visibility") ?? "")));
}

export async function setProfileFieldAction(formData: FormData): Promise<ActionResult> {
  return fromLanding(
    setLandingProfileField(
      String(formData.get("field") ?? ""),
      String(formData.get("visible") ?? ""),
    ),
  );
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return fromLanding(unlinkHandle());
}

export async function logoutAction(): Promise<ActionResult> {
  return fromLanding(signOutLandingDemo());
}

export type OrgSearchActionResult =
  | {
      ok: true;
      hits: {
        sid: string;
        name: string | null;
        rank: string | null;
        main: boolean;
        member: boolean;
        configured: boolean;
        memberCount: number | null;
      }[];
    }
  | { ok: false; error: string };

export async function searchOrgsAction(query: string): Promise<OrgSearchActionResult> {
  const current = getLandingAuth();
  if (!current.signedIn || !current.handleVerified) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const q = query.trim().toLowerCase();
  if (!q) return { ok: true, hits: [] };
  const upper = q.toUpperCase();
  const hits = current.orgs
    .filter(
      (org) =>
        org.sid.toUpperCase().includes(upper) ||
        (org.name ?? "").toLowerCase().includes(q),
    )
    .map((org) => {
      const app = current.appOrgs[org.sid.toUpperCase()];
      return {
        sid: org.sid,
        name: org.name,
        rank: org.rank,
        main: org.main,
        member: true,
        configured: Boolean(app),
        memberCount: app
          ? app.members.filter((member) => !member.leftAt).length
          : null,
      };
    });
  // Exact SID not in memberships: still report set-up status from local app orgs.
  if (hits.length === 0 && SID_PATTERN.test(upper)) {
    const app = current.appOrgs[upper];
    hits.push({
      sid: upper,
      name: app?.name ?? null,
      rank: null,
      main: false,
      member: false,
      configured: Boolean(app),
      memberCount: app
        ? app.members.filter((member) => !member.leftAt).length
        : null,
    });
  }
  return { ok: true, hits };
}
