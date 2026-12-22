/**
 * Browser-only landing verification for the static preview.
 * Mirrors Discord → RSI handle → bio code → verify without a server.
 * Organisation name is only required to open tools without a Discord session;
 * with Discord, membership stays separate (server ORG_SID / RSI org list).
 */
import type { AccountOrg, AccountState, AccountView } from "@/lib/auth/account-types";
import {
  normalizeAvatarSource,
  normalizeProfileFields,
  normalizeProfileVisibility,
  type AvatarSource,
  type ProfileVisibility,
  type ProfileVisibleFields,
} from "@/lib/auth/profile-prefs";
import { isAppOwner } from "@/lib/auth/app-owner";
import {
  defaultPermissionsForRank,
  isTopTwoOrgRank,
  type RankPermissionRow,
} from "@/lib/auth/org-permissions";
import { HANDLE_PATTERN, SID_PATTERN } from "@/lib/rsi/parse";
import { newVerificationCode } from "@/lib/verification-code";
import { orgCacheIsFresh, orgCheckFromList } from "@/preview/org-cache";

const STORAGE_KEY = "sc-org-preview-landing-auth-v1";

export type PreviewAppOrg = {
  sid: string;
  name: string | null;
  initializedAt: string;
  membersSyncedAt: string;
  members: { rsiHandle: string; rank: string | null; main: boolean; leftAt: string | null }[];
  rankPermissions: RankPermissionRow[];
};

export type LandingAuthState = {
  signedIn: boolean;
  username: string;
  /** Guest org when opening tools without Discord; selected org after Discord sign-in. */
  orgSid: string | null;
  /** Guest (or signed-in) may open tools in personal mode without an org. */
  toolsUnlocked: boolean;
  rsiHandle: string | null;
  verificationCode: string | null;
  handleVerified: boolean;
  /** Public orgs from RSI `/citizens/{handle}/organizations` (cached per handle). */
  orgs: AccountOrg[];
  /** Handle the cached `orgs` list belongs to (lower-cased compare). */
  orgsHandle: string | null;
  orgsError: string | null;
  orgsFetchedAt: string | null;
  /** Orgs initialized in this browser (members + rank permissions). */
  appOrgs: Record<string, PreviewAppOrg>;
  avatarSource: AvatarSource;
  profileVisibility: ProfileVisibility;
  profileFields: ProfileVisibleFields;
};

const EMPTY: LandingAuthState = {
  signedIn: false,
  username: "Demo Pilot",
  orgSid: null,
  toolsUnlocked: false,
  rsiHandle: null,
  verificationCode: null,
  handleVerified: false,
  orgs: [],
  orgsHandle: null,
  orgsError: null,
  orgsFetchedAt: null,
  appOrgs: {},
  avatarSource: "rsi",
  profileVisibility: "private",
  profileFields: { picture: true, handle: true, orgs: true, discord: false },
};

export type LandingAuthResult =
  | { ok: true; notice: string; state: LandingAuthState }
  | { ok: false; error: string; state: LandingAuthState };

/** Discord session, personal unlock, or a guest organisation name unlocks tools. */
export function canOpenOrgTools(auth: LandingAuthState = getLandingAuth()): boolean {
  return auth.signedIn || auth.toolsUnlocked || Boolean(auth.orgSid);
}

/** Open tools in personal mode without Discord or an organisation. */
export function unlockPersonalTools(): LandingAuthResult {
  const current = read();
  const state = write({
    ...current,
    toolsUnlocked: true,
    // Keep any prior guest org; personal mode clears selection.
    orgSid: null,
  });
  return {
    ok: true,
    notice: "Opening tools in personal mode.",
    state,
  };
}

/** Store an organisation name so tools can open without Discord. */
export function setGuestOrg(orgSidRaw: string): LandingAuthResult {
  const orgSid = orgSidRaw.trim().toUpperCase();
  if (!SID_PATTERN.test(orgSid)) {
    return {
      ok: false,
      error: "Enter an organisation SID: 2 to 20 letters, digits, dashes or underscores.",
      state: read(),
    };
  }
  const current = read();
  const state = write({
    ...current,
    orgSid,
    toolsUnlocked: true,
  });
  return {
    ok: true,
    notice: `Opening tools for ${orgSid} without Discord.`,
    state,
  };
}

function read(): LandingAuthState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<LandingAuthState>;
    return {
      ...EMPTY,
      ...parsed,
      toolsUnlocked: Boolean(parsed.toolsUnlocked) || Boolean(parsed.orgSid),
      orgs: Array.isArray(parsed.orgs) ? parsed.orgs : [],
      appOrgs: parsed.appOrgs && typeof parsed.appOrgs === "object" ? parsed.appOrgs : {},
      avatarSource: normalizeAvatarSource(parsed.avatarSource),
      profileVisibility: normalizeProfileVisibility(parsed.profileVisibility),
      profileFields: normalizeProfileFields(parsed.profileFields),
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(next: LandingAuthState): LandingAuthState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep working in memory for this tab if storage is blocked.
  }
  return next;
}

export function getLandingAuth(): LandingAuthState {
  if (typeof window === "undefined") return { ...EMPTY };
  return read();
}

export function clearLandingAuth(): LandingAuthState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return { ...EMPTY };
}

export function signInLandingDemo(): LandingAuthResult {
  const state = write({
    ...read(),
    signedIn: true,
    username: "Demo Pilot",
    // Org name is only for guest access; Discord path does not need it.
    orgSid: null,
  });
  return { ok: true, notice: "Signed in locally (demo Discord session).", state };
}

/** Issue a one-time bio code — RSI handle only. */
export function claimLandingHandle(handleRaw: string): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  const handle = handleRaw.trim();
  if (!HANDLE_PATTERN.test(handle)) {
    return {
      ok: false,
      error: "Enter your RSI handle: 3 to 30 letters, digits, dashes or underscores.",
      state: current,
    };
  }
  if (current.handleVerified) {
    return {
      ok: false,
      error: "A handle is already verified. Sign out to start over.",
      state: current,
    };
  }
  const same =
    current.rsiHandle?.toLowerCase() === handle.toLowerCase() && current.verificationCode;
  if (same) {
    return {
      ok: true,
      notice: "Your code is unchanged. Paste it into your RSI bio (or verify locally).",
      state: current,
    };
  }
  const state = write({
    ...current,
    rsiHandle: handle,
    verificationCode: newVerificationCode(),
    handleVerified: false,
    orgs: [],
    orgsHandle: null,
    orgsError: null,
    orgsFetchedAt: null,
  });
  return {
    ok: true,
    notice: "Code issued. In the full app you paste it into your RSI bio; here you can verify locally.",
    state,
  };
}

export function verifyLandingHandle(): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  if (current.handleVerified && current.rsiHandle) {
    return { ok: true, notice: "Handle already verified.", state: current };
  }
  if (!current.rsiHandle || !current.verificationCode) {
    return {
      ok: false,
      error: "Enter your RSI handle first to get a code.",
      state: current,
    };
  }
  // Keep a prior org cache for this same handle so verify does not flash empty.
  const sameHandle =
    current.orgsHandle?.toLowerCase() === current.rsiHandle.toLowerCase();
  const state = write({
    ...current,
    verificationCode: null,
    handleVerified: true,
    orgs: sameHandle ? current.orgs : [],
    orgsHandle: sameHandle ? current.orgsHandle : null,
    orgsError: sameHandle ? current.orgsError : null,
    orgsFetchedAt: sameHandle ? current.orgsFetchedAt : null,
  });
  return {
    ok: true,
    notice: `Handle ${state.rsiHandle} verified.`,
    state,
  };
}

/** Persist RSI organisation list (or an error) after a preview fetch. */
export function saveLandingOrgs(
  orgs: AccountOrg[],
  error: string | null = null,
  handle: string | null = null,
): LandingAuthState {
  const current = read();
  const orgsHandle = (handle ?? current.rsiHandle)?.trim() || null;
  let orgSid = current.orgSid;
  // Drop selection when the user left that org on RSI.
  if (orgSid && !error) {
    const stillIn = orgs.some((org) => org.sid.toUpperCase() === orgSid!.toUpperCase());
    if (!stillIn) orgSid = null;
  }
  return write({
    ...current,
    orgs,
    orgsHandle,
    orgsError: error,
    orgsFetchedAt: new Date().toISOString(),
    orgSid,
  });
}

/** Seed a local "initialized" org from a synthetic or proxied member roster. */
export function initLandingOrg(
  sidRaw: string,
  members: { rsiHandle: string; rank: string | null; main?: boolean }[],
  name: string | null = null,
): LandingAuthResult {
  const current = read();
  const sid = sidRaw.trim().toUpperCase();
  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Enter a valid organisation SID.", state: current };
  }
  if (!current.handleVerified) {
    return { ok: false, error: "Verify your RSI handle first.", state: current };
  }
  const visible = members.filter((member) => member.rsiHandle);
  if (!visible.length) {
    return {
      ok: false,
      error: `No public members available for ${sid}.`,
      state: current,
    };
  }
  const ranks = [...new Set(visible.map((member) => member.rank?.trim() || "Member"))];
  const rankPermissions = ranks.map((rank) => ({
    rank,
    ...defaultPermissionsForRank(rank),
  }));
  const now = new Date().toISOString();
  const appOrg: PreviewAppOrg = {
    sid,
    name,
    initializedAt: now,
    membersSyncedAt: now,
    members: visible.map((member) => ({
      rsiHandle: member.rsiHandle,
      rank: member.rank,
      main: Boolean(member.main),
      leftAt: null,
    })),
    rankPermissions,
  };
  const state = write({
    ...current,
    orgSid: sid,
    appOrgs: { ...current.appOrgs, [sid]: appOrg },
  });
  return {
    ok: true,
    notice: `Initialized ${sid}: ${visible.length} member${visible.length === 1 ? "" : "s"}, ${ranks.length} rank${ranks.length === 1 ? "" : "s"}.`,
    state,
  };
}

export function saveLandingRankPermissions(
  sidRaw: string,
  ranks: RankPermissionRow[],
): LandingAuthResult {
  const current = read();
  const sid = sidRaw.trim().toUpperCase();
  const appOrg = current.appOrgs[sid];
  if (!appOrg) {
    return { ok: false, error: "Initialize the org before editing ranks.", state: current };
  }
  const check = orgCheckFromList(current.orgs, sid);
  if (
    !isTopTwoOrgRank(
      check.orgRank,
      appOrg.rankPermissions.map((row) => row.rank),
    )
  ) {
    return {
      ok: false,
      error: "Only the highest two ranks (or the app owner) can edit rank permissions.",
      state: current,
    };
  }
  if (!ranks.some((row) => row.canManageRanks)) {
    return {
      ok: false,
      error: "At least one rank must keep “manage ranks”.",
      state: current,
    };
  }
  const state = write({
    ...current,
    appOrgs: {
      ...current.appOrgs,
      [sid]: { ...appOrg, rankPermissions: ranks },
    },
  });
  return { ok: true, notice: `Saved rank permissions for ${sid}.`, state };
}

/** Mark orgs stale so the next account/landing load fetches RSI again. */
export function invalidateLandingOrgs(): LandingAuthState {
  const current = read();
  return write({
    ...current,
    orgsFetchedAt: null,
  });
}

/** Optional app/guest org SID used when interpreting the cached org list. */
export function setLandingOrgSid(orgSidRaw: string | null): LandingAuthState {
  const current = read();
  const orgSid = orgSidRaw?.trim().toUpperCase() || null;
  if (orgSid && !SID_PATTERN.test(orgSid)) return current;
  return write({ ...current, orgSid });
}

export function setLandingAvatarSource(raw: string): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  const source = raw.trim().toLowerCase();
  if (source !== "rsi" && source !== "discord") {
    return {
      ok: false,
      error: "Choose the RSI picture or the Discord picture.",
      state: current,
    };
  }
  if (source === "rsi" && (!current.handleVerified || !current.rsiHandle)) {
    return {
      ok: false,
      error: "Verify your RSI handle before using the RSI picture.",
      state: current,
    };
  }
  const state = write({ ...current, avatarSource: source });
  return {
    ok: true,
    notice: source === "discord" ? "Using the Discord picture." : "Using the RSI picture.",
    state,
  };
}

export function setLandingProfileVisibility(raw: string): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  const visibility = raw.trim().toLowerCase();
  if (visibility !== "private" && visibility !== "org" && visibility !== "public") {
    return {
      ok: false,
      error: "Choose private, org / friends, or public.",
      state: current,
    };
  }
  const state = write({ ...current, profileVisibility: visibility });
  const notice =
    visibility === "public"
      ? "Profile is public."
      : visibility === "org"
        ? "Profile is visible to org / friends."
        : "Profile is private.";
  return { ok: true, notice, state };
}

export function setLandingProfileField(fieldRaw: string, visibleRaw: string): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  const field = fieldRaw.trim().toLowerCase();
  if (field !== "picture" && field !== "handle" && field !== "orgs" && field !== "discord") {
    return {
      ok: false,
      error: "Choose picture, RSI handle, organisations, or Discord identity.",
      state: current,
    };
  }
  const visible = visibleRaw === "1" || visibleRaw === "true" || visibleRaw === "on";
  const profileFields = { ...normalizeProfileFields(current.profileFields), [field]: visible };
  const state = write({ ...current, profileFields });
  const notice =
    field === "orgs"
      ? visible
        ? "Organisations are visible to others."
        : "Organisations are hidden from others."
      : `${field === "picture" ? "Picture" : field === "handle" ? "RSI handle" : "Discord identity"} is ${visible ? "visible to" : "hidden from"} others.`;
  return { ok: true, notice, state };
}

export function unlinkHandle(): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  const state = write({
    ...current,
    orgSid: null,
    rsiHandle: null,
    verificationCode: null,
    handleVerified: false,
    orgs: [],
    orgsHandle: null,
    orgsError: null,
    orgsFetchedAt: null,
  });
  return { ok: true, notice: "RSI handle unlinked.", state };
}

export function signOutLandingDemo(): LandingAuthResult {
  const state = clearLandingAuth();
  return { ok: true, notice: "Signed out.", state };
}

/** Map landing login fields into the Account page shape. */
export function accountStateFromLanding(auth: LandingAuthState = getLandingAuth()): AccountState {
  if (!auth.signedIn) {
    return {
      enabled: true,
      missing: [],
      guildRequired: false,
      orgSid: auth.orgSid,
      account: null,
      demo: true,
    };
  }

  const cacheForHandle =
    auth.handleVerified &&
    auth.rsiHandle &&
    auth.orgsHandle?.toLowerCase() === auth.rsiHandle.toLowerCase();
  const appOrgs = auth.appOrgs ?? {};
  const orgs: AccountOrg[] = cacheForHandle
    ? auth.orgs.map((org) => ({
        ...org,
        configured: Boolean(
          (auth.orgSid && org.sid.toUpperCase() === auth.orgSid.toUpperCase()) ||
            appOrgs[org.sid.toUpperCase()],
        ),
        active: true,
      }))
    : [];
  const check = auth.handleVerified
    ? orgCheckFromList(orgs, auth.orgSid)
    : { orgMember: false, orgStatus: null, orgRank: null };

  const selected = auth.orgSid;
  const appOrg = selected ? appOrgs[selected.toUpperCase()] : undefined;
  const rankPermissions = appOrg?.rankPermissions ?? [];
  const discordId = "local-demo";
  const owner = isAppOwner(discordId);
  const canManage = Boolean(
    selected &&
      (owner ||
        (check.orgMember &&
          (appOrg
            ? isTopTwoOrgRank(
                check.orgRank,
                rankPermissions.map((row) => row.rank),
              )
            : true))),
  );

  const account: AccountView = {
    discordId,
    username: auth.username.toLowerCase().replace(/\s+/g, "-"),
    globalName: auth.username,
    avatarUrl: null,
    avatarSource: normalizeAvatarSource(auth.avatarSource),
    profileVisibility: normalizeProfileVisibility(auth.profileVisibility),
    profileFields: normalizeProfileFields(auth.profileFields),
    guildMember: true,
    rsiHandle: auth.rsiHandle,
    handleVerified: auth.handleVerified,
    verificationCode: auth.verificationCode,
    orgMember: check.orgMember,
    orgStatus: check.orgStatus,
    orgRank: check.orgRank,
    // Only stamp when we actually fetched/cached orgs — never invent "now"
    // (that re-triggered the account page fetch effect every render).
    orgCheckedAt: cacheForHandle ? auth.orgsFetchedAt : null,
    orgStale: Boolean(cacheForHandle && auth.orgsFetchedAt && !orgCacheIsFresh(auth)),
    orgs,
    selectedOrgSid: selected,
    selectedOrgInitialized: Boolean(appOrg),
    selectedOrgMemberCount: appOrg
      ? appOrg.members.filter((member) => !member.leftAt).length
      : null,
    canManageRanks: Boolean(canManage),
    rankPermissions: canManage ? rankPermissions : undefined,
  };

  return {
    enabled: true,
    missing: [],
    guildRequired: false,
    orgSid: auth.orgSid,
    account,
    demo: true,
    orgsError: cacheForHandle ? auth.orgsError : null,
  };
}
