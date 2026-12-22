"use server";

import { revalidatePath } from "next/cache";
import { currentAccount, getAccountState } from "@/lib/auth/accounts";
import { authEnabled } from "@/lib/auth/config";
import {
  claimHandle,
  initSelectedOrg,
  recheckOrg,
  selectOrg,
  unlinkHandle,
  updateOrgLocations,
  updateRankPermissions,
  verifyHandle,
  type LinkResult,
} from "@/lib/auth/linking";
import { searchOrganisations, type OrgSearchHit } from "@/lib/auth/org-access";
import type { RankPermissionRow } from "@/lib/auth/org-permissions";
import { setAvatarSource, setProfileField, setProfileVisibility } from "@/lib/auth/profile-access";
import { clearSessionCookie } from "@/lib/auth/session";
import { paths } from "@/lib/app-paths";
import { resolveOrgSid } from "@/lib/org-sid";
import { fetchOrgLogoMap } from "@/lib/rsi/client";
import { SID_PATTERN } from "@/lib/rsi/parse";

export type ActionResult = LinkResult;

async function withAccount(
  task: (row: NonNullable<Awaited<ReturnType<typeof currentAccount>>>) => Promise<LinkResult>,
): Promise<LinkResult> {
  try {
    if (!authEnabled()) return { ok: false, error: "Discord login is not configured." };
    const row = await currentAccount();
    if (!row) return { ok: false, error: "Sign in with Discord first." };
    const result = await task(row);
    revalidatePath(paths.landing);
    revalidatePath(paths.home);
    revalidatePath(paths.profile);
    revalidatePath(paths.settings);
    revalidatePath(paths.org);
    revalidatePath(paths.storage);
    revalidatePath(paths.mine);
    if (row.selected_org_sid) {
      revalidatePath(`/${row.selected_org_sid}`);
      revalidatePath(`/${row.selected_org_sid}/manage`);
    }
    return result;
  } catch (error) {
    console.error("account action failed", error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

export async function startHandleClaimAction(formData: FormData): Promise<ActionResult> {
  return withAccount((row) => claimHandle(row, String(formData.get("handle") ?? "")));
}

export async function verifyHandleAction(formData?: FormData): Promise<ActionResult> {
  const sid = resolveOrgSid(formData ? String(formData.get("orgSid") ?? "") : "");
  return withAccount((row) => verifyHandle(row, sid));
}

export async function recheckOrgAction(formData?: FormData): Promise<ActionResult> {
  const typed = formData ? String(formData.get("orgSid") ?? "").trim().toUpperCase() : "";
  const sid = SID_PATTERN.test(typed) ? typed : null;
  return withAccount((row) => recheckOrg(row, sid));
}

export async function selectOrgAction(formData: FormData): Promise<ActionResult> {
  return withAccount((row) => selectOrg(row, String(formData.get("orgSid") ?? "")));
}

export async function initOrgAction(formData?: FormData): Promise<ActionResult> {
  const sid = formData ? String(formData.get("orgSid") ?? "") : "";
  return withAccount((row) => initSelectedOrg(row, sid || null));
}

export async function saveRankPermissionsAction(formData: FormData): Promise<ActionResult> {
  const raw = String(formData.get("ranks") ?? "");
  const orgSid = String(formData.get("orgSid") ?? "");
  let ranks: RankPermissionRow[] = [];
  try {
    ranks = JSON.parse(raw) as RankPermissionRow[];
  } catch {
    return { ok: false, error: "Invalid rank permissions payload." };
  }
  return withAccount((row) => updateRankPermissions(row, ranks, orgSid || null));
}

export async function saveOrgLocationsAction(formData: FormData): Promise<ActionResult> {
  const orgSid = String(formData.get("orgSid") ?? "");
  const homeRaw = formData.get("homeLocation");
  const refineryRaw = formData.get("defaultRefineryLocation");
  return withAccount((row) =>
    updateOrgLocations(row, orgSid, {
      homeLocation: homeRaw == null ? undefined : String(homeRaw),
      defaultRefineryLocation: refineryRaw == null ? undefined : String(refineryRaw),
    }),
  );
}

export async function setAvatarSourceAction(formData: FormData): Promise<ActionResult> {
  return withAccount((row) => setAvatarSource(row, String(formData.get("avatarSource") ?? "")));
}

export async function setProfileVisibilityAction(formData: FormData): Promise<ActionResult> {
  return withAccount((row) =>
    setProfileVisibility(row, String(formData.get("visibility") ?? "")),
  );
}

export async function setProfileFieldAction(formData: FormData): Promise<ActionResult> {
  return withAccount((row) =>
    setProfileField(
      row,
      String(formData.get("field") ?? ""),
      String(formData.get("visible") ?? ""),
    ),
  );
}

export async function unlinkHandleAction(): Promise<ActionResult> {
  return withAccount((row) => unlinkHandle(row));
}

export async function logoutAction(): Promise<ActionResult> {
  await clearSessionCookie();
  revalidatePath(paths.landing);
  revalidatePath(paths.home);
  revalidatePath(paths.profile);
  revalidatePath(paths.settings);
  revalidatePath(paths.org);
  revalidatePath(paths.storage);
  revalidatePath(paths.mine);
  return { ok: true, notice: "Signed out." };
}

export type OrgSearchActionResult =
  | { ok: true; hits: OrgSearchHit[] }
  | { ok: false; error: string };

export async function searchOrgsAction(query: string): Promise<OrgSearchActionResult> {
  try {
    if (!authEnabled()) {
      return { ok: false, error: "Discord login is not configured." };
    }
    const state = await getAccountState();
    if (!state.account?.handleVerified) {
      return { ok: false, error: "Verify your RSI handle first." };
    }
    const hits = await searchOrganisations(query, state.account.orgs ?? []);
    const logos = await fetchOrgLogoMap(hits.map((hit) => hit.sid));
    return {
      ok: true,
      hits: hits.map((hit) => ({
        ...hit,
        logoUrl: logos[hit.sid.toUpperCase()] ?? hit.logoUrl ?? null,
      })),
    };
  } catch (error) {
    console.error("org search failed", error);
    return { ok: false, error: "Search failed. Try again." };
  }
}
