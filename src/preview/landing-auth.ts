/**
 * Browser-only landing verification for the static preview.
 * Mirrors Discord → RSI handle → bio code → verify without a server.
 * Organisation name is only required to open tools without a Discord session;
 * with Discord, membership stays separate (server ORG_SID / RSI org list).
 */
import type { AccountOrg, AccountState, AccountView } from "@/lib/auth/account-types";
import { HANDLE_PATTERN, SID_PATTERN } from "@/lib/rsi/parse";
import { newVerificationCode } from "@/lib/verification-code";

const STORAGE_KEY = "sc-org-preview-landing-auth-v1";

export type LandingAuthState = {
  signedIn: boolean;
  username: string;
  /** Guest org when opening tools without Discord; optional after Discord sign-in. */
  orgSid: string | null;
  rsiHandle: string | null;
  verificationCode: string | null;
  handleVerified: boolean;
  /** Public orgs from RSI `/citizens/{handle}/organizations` (preview fetch). */
  orgs: AccountOrg[];
  orgsError: string | null;
  orgsFetchedAt: string | null;
};

const EMPTY: LandingAuthState = {
  signedIn: false,
  username: "Demo Pilot",
  orgSid: null,
  rsiHandle: null,
  verificationCode: null,
  handleVerified: false,
  orgs: [],
  orgsError: null,
  orgsFetchedAt: null,
};

export type LandingAuthResult =
  | { ok: true; notice: string; state: LandingAuthState }
  | { ok: false; error: string; state: LandingAuthState };

/** Discord session, or a guest organisation name, unlocks the org tools. */
export function canOpenOrgTools(auth: LandingAuthState = getLandingAuth()): boolean {
  return auth.signedIn || Boolean(auth.orgSid);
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
    return { ...EMPTY, ...parsed };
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
  const state = write({
    ...current,
    verificationCode: null,
    handleVerified: true,
    // Orgs are loaded from RSI on the account page after verify.
    orgs: [],
    orgsError: null,
    orgsFetchedAt: null,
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
): LandingAuthState {
  const current = read();
  return write({
    ...current,
    orgs,
    orgsError: error,
    orgsFetchedAt: new Date().toISOString(),
  });
}

/** Mark orgs stale so the next account/landing load fetches RSI again. */
export function invalidateLandingOrgs(): LandingAuthState {
  const current = read();
  return write({
    ...current,
    orgsFetchedAt: null,
  });
}

/** Refresh org membership without issuing a new bio code. */
export function recheckLandingOrg(orgSidRaw?: string): LandingAuthResult {
  const current = read();
  if (!current.signedIn) {
    return { ok: false, error: "Sign in with Discord first.", state: current };
  }
  if (!current.handleVerified || !current.rsiHandle) {
    return {
      ok: false,
      error: "Verify your RSI handle first.",
      state: current,
    };
  }
  const nextSid = (orgSidRaw ?? current.orgSid ?? "").trim().toUpperCase();
  if (nextSid && !SID_PATTERN.test(nextSid)) {
    return {
      ok: false,
      error: "Enter a valid organisation SID to re-check.",
      state: current,
    };
  }
  const orgSid = nextSid || current.orgSid;
  const state = write({
    ...current,
    orgSid,
    verificationCode: null,
    handleVerified: true,
    // Force a fresh RSI organisations read on re-check.
    orgsFetchedAt: null,
  });
  return {
    ok: true,
    notice: orgSid
      ? `Confirmed: ${state.rsiHandle} checked for ${orgSid} (local).`
      : `Confirmed: ${state.rsiHandle} is still verified (local).`,
    state,
  };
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

  const orgs: AccountOrg[] =
    auth.handleVerified && auth.orgs.length
      ? auth.orgs.map((org) => ({
          ...org,
          configured: Boolean(
            auth.orgSid && org.sid.toUpperCase() === auth.orgSid.toUpperCase(),
          ),
        }))
      : [];

  const account: AccountView = {
    discordId: "local-demo",
    username: auth.username.toLowerCase().replace(/\s+/g, "-"),
    globalName: auth.username,
    avatarUrl: null,
    guildMember: true,
    rsiHandle: auth.rsiHandle,
    handleVerified: auth.handleVerified,
    verificationCode: auth.verificationCode,
    orgMember: auth.handleVerified,
    orgStatus: auth.handleVerified ? "member" : null,
    orgRank: auth.handleVerified ? "Member" : null,
    orgCheckedAt: auth.orgsFetchedAt ?? (auth.handleVerified ? new Date().toISOString() : null),
    orgStale: false,
    orgs,
  };

  return {
    enabled: true,
    missing: [],
    guildRequired: false,
    orgSid: auth.orgSid,
    account,
    demo: true,
    orgsError: auth.orgsError,
  };
}
