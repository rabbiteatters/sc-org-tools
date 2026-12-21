import { sharedSql } from "@/lib/db";
import { fetchCitizenOrganizations, fetchProfile } from "@/lib/rsi/client";
import { HANDLE_PATTERN } from "@/lib/rsi/parse";
import type { LinkResult } from "./linking";
import {
  getAccountByDiscordId,
  getVerifiedAccountByHandle,
  type AccountRow,
} from "./accounts";
import { avatarUrl } from "./discord";
import { currentDiscordId } from "./session";
import {
  normalizeAvatarSource,
  normalizeProfileVisibility,
  type AvatarSource,
  type ProfileVisibility,
} from "./profile-prefs";

export type PublicProfile = {
  handle: string;
  pictureSrc: string | null;
  avatarSource: AvatarSource;
  visibility: ProfileVisibility;
  orgs: { sid: string; name: string | null; rank: string | null; main: boolean }[];
  owner: boolean;
};

async function publicOrgSids(handle: string): Promise<Set<string> | null> {
  const result = await fetchCitizenOrganizations(handle, { fresh: false });
  if (!result.ok) return null;
  const sids = new Set<string>();
  for (const org of result.value) {
    if (org.sid && !org.hidden) sids.add(org.sid.toUpperCase());
  }
  return sids;
}

function sharesOrg(owner: Set<string>, viewer: Set<string>): boolean {
  for (const sid of owner) {
    if (viewer.has(sid)) return true;
  }
  return false;
}

export async function canViewProfile(
  owner: AccountRow,
  viewer: AccountRow | null,
): Promise<boolean> {
  if (viewer && viewer.discord_id === owner.discord_id) return true;
  const visibility = normalizeProfileVisibility(owner.profile_visibility);
  if (visibility === "public") return true;
  if (visibility === "private") return false;
  if (!viewer?.handle_verified_at || !viewer.rsi_handle || !owner.rsi_handle) return false;
  const [ownerOrgs, viewerOrgs] = await Promise.all([
    publicOrgSids(owner.rsi_handle),
    publicOrgSids(viewer.rsi_handle),
  ]);
  if (!ownerOrgs || !viewerOrgs) return false;
  return sharesOrg(ownerOrgs, viewerOrgs);
}

/** Load a profile the current visitor may see. Null covers missing and denied. */
export async function loadVisibleProfile(handle: string): Promise<PublicProfile | null> {
  if (!HANDLE_PATTERN.test(handle.trim())) return null;
  const owner = await getVerifiedAccountByHandle(handle);
  if (!owner?.rsi_handle) return null;
  const viewerId = await currentDiscordId();
  const viewer = viewerId ? await getAccountByDiscordId(viewerId) : null;
  if (!(await canViewProfile(owner, viewer))) return null;

  const source = normalizeAvatarSource(owner.avatar_source);
  const discordPicture = avatarUrl(owner.discord_id, owner.avatar);
  let rsiPicture: string | null = null;
  if (source === "rsi") {
    const profile = await fetchProfile(owner.rsi_handle);
    if (profile.ok) rsiPicture = profile.value.imageUrl;
  }
  const orgsResult = await fetchCitizenOrganizations(owner.rsi_handle, { fresh: false });
  const orgs = orgsResult.ok
    ? orgsResult.value
        .filter((org) => org.sid && !org.hidden)
        .map((org) => ({
          sid: org.sid!.toUpperCase(),
          name: org.name,
          rank: org.rank,
          main: org.main,
        }))
    : [];

  return {
    handle: owner.rsi_handle,
    pictureSrc: source === "discord" ? discordPicture : rsiPicture,
    avatarSource: source,
    visibility: normalizeProfileVisibility(owner.profile_visibility),
    orgs,
    owner: Boolean(viewer && viewer.discord_id === owner.discord_id),
  };
}

export async function setAvatarSource(row: AccountRow, raw: string): Promise<LinkResult> {
  const source = raw.trim().toLowerCase();
  if (source !== "rsi" && source !== "discord") {
    return { ok: false, error: "Choose the RSI picture or the Discord picture." };
  }
  if (source === "rsi" && (!row.handle_verified_at || !row.rsi_handle)) {
    return { ok: false, error: "Verify your RSI handle before using the RSI picture." };
  }
  await sharedSql(
    `update member_accounts
     set avatar_source = $2, updated_at = now()
     where discord_id = $1`,
    [row.discord_id, source],
  );
  return {
    ok: true,
    notice: source === "discord" ? "Using the Discord picture." : "Using the RSI picture.",
  };
}

export async function setProfileVisibility(row: AccountRow, raw: string): Promise<LinkResult> {
  const visibility = raw.trim().toLowerCase();
  if (visibility !== "private" && visibility !== "org" && visibility !== "public") {
    return { ok: false, error: "Choose private, org / friends, or public." };
  }
  await sharedSql(
    `update member_accounts
     set profile_visibility = $2, updated_at = now()
     where discord_id = $1`,
    [row.discord_id, visibility],
  );
  const notice =
    visibility === "public"
      ? "Profile is public."
      : visibility === "org"
        ? "Profile is visible to org / friends."
        : "Profile is private.";
  return { ok: true, notice };
}
