import { randomUUID } from "node:crypto";
import { sharedSql } from "@/lib/db";
import { authConfig, authEnabled, missingAuthEnv, orgCheckMaxAgeHours } from "./config";
import { avatarUrl, type DiscordUser, type GuildMember } from "./discord";
import { currentDiscordId } from "./session";
import {
  configuredOrgSid,
  configuredOrgSids,
  fetchCitizenOrganizations,
  fetchProfile,
  RSI_SUCCESS_TTL_MS,
} from "@/lib/rsi/client";
import type { RsiOrgMembership } from "@/lib/rsi/parse";
import type {
  AccountOrg,
  AccountState,
  AccountView,
  HoldingAccess,
  OrgStatus,
} from "./account-types";
import { OPEN_ACCESS } from "./account-types";
import { isAppOwner } from "./app-owner";
import {
  normalizeAvatarSource,
  normalizeProfileFields,
  normalizeProfileVisibility,
} from "./profile-prefs";
import { getBetaAccessStanding } from "./beta-access";
import {
  canEditOrgManageConfig,
  getAppOrg,
  getRankPermissions,
  listInitializedSids,
  permissionsForRank,
} from "./orgs";

export type AccountRow = {
  id: string;
  discord_id: string;
  discord_username: string;
  discord_global_name: string | null;
  avatar: string | null;
  guild_member: boolean;
  discord_roles: string[];
  rsi_handle: string | null;
  verification_code: string | null;
  verification_issued_at: string | null;
  handle_verified_at: string | null;
  org_member: boolean;
  org_status: OrgStatus | null;
  org_checked_at: string | null;
  org_rank: string | null;
  selected_org_sid: string | null;
  last_login_at: string;
  previous_login_at: string | null;
  avatar_source: string | null;
  profile_visibility: string | null;
  profile_show_picture: boolean | null;
  profile_show_handle: boolean | null;
  profile_show_orgs: boolean | null;
  profile_show_discord: boolean | null;
};

const COLUMNS = `id, discord_id, discord_username, discord_global_name, avatar,
  guild_member, discord_roles, rsi_handle, verification_code,
  verification_issued_at, handle_verified_at, org_member, org_status,
  org_checked_at, org_rank, selected_org_sid, last_login_at, previous_login_at,
  avatar_source, profile_visibility,
  profile_show_picture, profile_show_handle, profile_show_orgs, profile_show_discord`;

export const CODE_TTL_HOURS = 24;
export { newVerificationCode } from "@/lib/verification-code";

export async function getVerifiedAccountByHandle(handle: string): Promise<AccountRow | null> {
  const trimmed = handle.trim();
  if (!trimmed) return null;
  const rows = await sharedSql<AccountRow>(
    `select ${COLUMNS} from member_accounts
     where handle_verified_at is not null
       and lower(rsi_handle) = lower($1)`,
    [trimmed],
  );
  return rows[0] ?? null;
}

export async function getAccountByDiscordId(discordId: string): Promise<AccountRow | null> {
  const id = String(discordId);
  const rows = await sharedSql<AccountRow>(
    `select ${COLUMNS} from member_accounts where discord_id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Keep a signed-in Discord id usable even if the identity row is missing on this slot. */
async function ensureAccountRow(discordId: string): Promise<AccountRow> {
  const id = String(discordId);
  const existing = await getAccountByDiscordId(id);
  if (existing) return existing;
  const rows = await sharedSql<AccountRow>(
    `insert into member_accounts (id, discord_id, discord_username)
     values ($1, $2, $3)
     on conflict (discord_id) do update set updated_at = now()
     returning ${COLUMNS}`,
    [randomUUID(), id, `discord-${id}`],
  );
  return rows[0]!;
}

export async function currentAccount(): Promise<AccountRow | null> {
  const discordId = await currentDiscordId();
  if (!discordId) return null;
  return (await getAccountByDiscordId(discordId)) ?? ensureAccountRow(discordId);
}

export async function upsertLogin(
  user: DiscordUser,
  guild: GuildMember | null,
): Promise<AccountRow> {
  const rows = await sharedSql<AccountRow>(
    `insert into member_accounts (
       id, discord_id, discord_username, discord_global_name, avatar,
       guild_member, discord_roles
     ) values ($1, $2, $3, $4, $5, $6, $7::jsonb)
     on conflict (discord_id) do update set
       discord_username = excluded.discord_username,
       discord_global_name = excluded.discord_global_name,
       avatar = excluded.avatar,
       guild_member = excluded.guild_member,
       discord_roles = excluded.discord_roles,
       previous_login_at = member_accounts.last_login_at,
       last_login_at = now(),
       updated_at = now()
     returning ${COLUMNS}`,
    [
      randomUUID(),
      user.id,
      user.username,
      user.globalName,
      user.avatar,
      guild !== null,
      JSON.stringify(guild?.roles ?? []),
    ],
  );
  return rows[0];
}

export function isStale(checkedAt: string | null, now = Date.now()): boolean {
  if (!checkedAt) return true;
  return now - new Date(checkedAt).getTime() > orgCheckMaxAgeHours() * 3_600_000;
}

/** True when the RSI success-cache window has elapsed (periodic recheck). */
export function needsOrgListRefresh(checkedAt: string | null, now = Date.now()): boolean {
  if (!checkedAt) return true;
  const age = now - new Date(checkedAt).getTime();
  return Number.isNaN(age) || age < 0 || age >= RSI_SUCCESS_TTL_MS;
}

/** Selected org for org-view mode. Null means personal mode (no org required). */
export function activeOrgSid(row: Pick<AccountRow, "selected_org_sid">): string | null {
  return row.selected_org_sid?.trim().toUpperCase() || null;
}

/**
 * Which of these RSI handles already have a verified account in this app
 * (case-insensitive). Returns lowercased handles.
 */
export async function verifiedRsiHandles(handles: string[]): Promise<Set<string>> {
  const unique = [
    ...new Set(handles.map((handle) => handle.trim().toLowerCase()).filter(Boolean)),
  ];
  if (!unique.length) return new Set();
  const placeholders = unique.map((_, index) => `$${index + 1}`).join(", ");
  const rows = await sharedSql<{ rsi_handle: string }>(
    `select rsi_handle from member_accounts
     where handle_verified_at is not null
       and lower(rsi_handle) in (${placeholders})`,
    unique,
  );
  return new Set(rows.map((row) => row.rsi_handle.toLowerCase()));
}

export function toView(row: AccountRow): AccountView {
  const pending = !row.handle_verified_at && row.rsi_handle && row.verification_code;
  return {
    discordId: row.discord_id,
    username: row.discord_username,
    globalName: row.discord_global_name,
    avatarUrl: avatarUrl(row.discord_id, row.avatar),
    guildMember: row.guild_member,
    rsiHandle: row.rsi_handle,
    handleVerified: row.handle_verified_at !== null,
    verificationCode: pending ? row.verification_code : null,
    orgMember: row.org_member,
    orgStatus: row.org_status,
    orgRank: row.org_rank,
    orgCheckedAt: row.org_checked_at,
    orgStale: isStale(row.org_checked_at),
    selectedOrgSid: row.selected_org_sid,
    lastLoginAt: row.last_login_at,
    previousLoginAt: row.previous_login_at,
    accountKind: "discord",
    avatarSource: normalizeAvatarSource(row.avatar_source),
    profileVisibility: normalizeProfileVisibility(row.profile_visibility),
    profileFields: normalizeProfileFields({
      picture: row.profile_show_picture !== false,
      handle: row.profile_show_handle !== false,
      orgs: row.profile_show_orgs !== false,
      discord: row.profile_show_discord === true,
    }),
  };
}

function membershipFromList(
  orgs: RsiOrgMembership[],
  sid: string | null,
): { orgMember: boolean; orgStatus: OrgStatus | null; orgRank: string | null } {
  if (!sid) {
    if (!orgs.some((org) => org.sid)) {
      return { orgMember: false, orgStatus: null, orgRank: null };
    }
    const main = orgs.find((org) => org.main && org.sid) ?? orgs.find((org) => org.sid);
    return {
      orgMember: true,
      orgStatus: "member",
      orgRank: main?.rank ?? null,
    };
  }
  const hit = orgs.find(
    (org) => org.sid && org.sid.toUpperCase() === sid.toUpperCase() && !org.hidden,
  );
  if (hit) {
    return { orgMember: true, orgStatus: "member", orgRank: hit.rank };
  }
  const hidden = orgs.some((org) => org.hidden && org.main);
  if (hidden) return { orgMember: false, orgStatus: "hidden", orgRank: null };
  return { orgMember: false, orgStatus: "not_member", orgRank: null };
}

/**
 * Persist a successful org-list fetch: stamp last-checked, refresh membership
 * against the selected/configured SID, and clear selection if the user left.
 */
export async function applyOrgListCheck(
  row: AccountRow,
  orgs: RsiOrgMembership[],
): Promise<AccountRow> {
  const selected = row.selected_org_sid?.trim().toUpperCase() || null;
  let nextSelected = selected;
  // Stamp membership against the selected org when in org view; otherwise any
  // public org membership (personal mode does not auto-select an org).
  let activeSid = selected;

  if (selected) {
    const stillIn = orgs.some(
      (org) => org.sid && org.sid.toUpperCase() === selected && !org.hidden,
    );
    if (!stillIn) {
      nextSelected = null;
      activeSid = null;
    }
  }

  const check = membershipFromList(orgs, activeSid);
  const rows = await sharedSql<AccountRow>(
    `update member_accounts
     set org_member = $2,
         org_status = $3,
         org_rank = $4,
         org_checked_at = now(),
         selected_org_sid = $5,
         updated_at = now()
     where discord_id = $1
     returning ${COLUMNS}`,
    [
      row.discord_id,
      check.orgMember,
      check.orgStatus,
      check.orgRank,
      nextSelected,
    ],
  );
  return rows[0] ?? row;
}

async function mapAccountOrgs(
  orgs: RsiOrgMembership[],
): Promise<AccountOrg[]> {
  const envConfigured = new Set(configuredOrgSids());
  const initialized = await listInitializedSids();
  return orgs
    .filter((org) => org.sid)
    .map((org) => {
      const sid = org.sid!.toUpperCase();
      return {
        sid,
        name: org.name,
        rank: org.rank,
        main: org.main,
        configured: envConfigured.has(sid) || initialized.has(sid),
        active: true,
      };
    });
}

/**
 * Load orgs for a verified handle, stamp last-checked on success, and drop
 * selection when the user is no longer listed.
 */
export async function refreshVerifiedOrgs(
  row: AccountRow,
): Promise<{ row: AccountRow; orgs: AccountOrg[] }> {
  const handle = row.rsi_handle;
  if (!handle) return { row, orgs: [] };

  const fresh = needsOrgListRefresh(row.org_checked_at);
  const result = await fetchCitizenOrganizations(handle, { fresh });
  if (!result.ok) {
    // Keep prior stamp/status on transient failure; list empty for this render.
    return { row, orgs: [] };
  }

  let nextRow = row;
  if (fresh || !row.org_checked_at) {
    nextRow = await applyOrgListCheck(row, result.value);
  } else if (row.selected_org_sid) {
    // Even on cache hit, drop selection if the cached list no longer includes it.
    const stillIn = result.value.some(
      (org) =>
        org.sid &&
        org.sid.toUpperCase() === row.selected_org_sid!.toUpperCase() &&
        !org.hidden,
    );
    if (!stillIn) {
      nextRow = await applyOrgListCheck(row, result.value);
    }
  }

  return { row: nextRow, orgs: await mapAccountOrgs(result.value) };
}

export async function getAccountState(): Promise<AccountState> {
  const config = authConfig();
  const orgSid = configuredOrgSid();
  if (!config) {
    return {
      enabled: false,
      missing: missingAuthEnv(),
      guildRequired: false,
      orgSid,
      account: null,
    };
  }
  let row = await currentAccount();
  if (!row) {
    return {
      enabled: true,
      missing: [],
      guildRequired: config.guildId !== null,
      orgSid,
      account: null,
    };
  }

  let orgs: AccountOrg[] = [];
  let rsiAvatarUrl: string | null = null;
  if (row.handle_verified_at && row.rsi_handle) {
    const handle = row.rsi_handle;
    const refreshed = await refreshVerifiedOrgs(row);
    row = refreshed.row;
    orgs = refreshed.orgs;
    const profile = await fetchProfile(handle);
    if (profile.ok) rsiAvatarUrl = profile.value.imageUrl;
  }

  const account = toView(row);
  account.orgs = orgs;
  account.rsiAvatarUrl = rsiAvatarUrl;
  account.isAppOwner = isAppOwner(account.discordId);
  const betaStanding = await getBetaAccessStanding(account.discordId);
  account.betaAccess = betaStanding.allowed;
  account.betaAccessRevoked = betaStanding.revoked;
  account.betaRenewRequested = betaStanding.renewRequested;

  const selected = account.selectedOrgSid ?? null;
  const owner = account.isAppOwner;
  if (selected) {
    const appOrg = await getAppOrg(selected);
    account.selectedOrgInitialized = Boolean(appOrg);
    account.selectedOrgMemberCount = appOrg?.memberCount ?? null;
    if (account.orgMember || owner) {
      account.canManageRanks = await canEditOrgManageConfig(
        account.discordId,
        selected,
        account.orgRank,
        { orgMember: account.orgMember || owner },
      );
      if (account.canManageRanks && appOrg) {
        account.rankPermissions = await getRankPermissions(selected);
      }
    } else {
      account.canManageRanks = false;
    }
  } else {
    account.selectedOrgInitialized = false;
    account.canManageRanks = false;
  }

  return {
    enabled: true,
    missing: [],
    guildRequired: config.guildId !== null,
    orgSid: selected ?? orgSid,
    account,
  };
}

/**
 * Holding controls: verified users manage personal data without an org.
 * When an org is selected (org view), membership and rank permissions apply.
 * Without Discord login configured the app is open, as it was before.
 */
export async function accessFor(row: AccountRow | null): Promise<HoldingAccess> {
  if (!authEnabled()) return OPEN_ACCESS;
  if (!row) {
    return {
      canManage: false,
      reason: "Sign in with Discord and verify your RSI handle to hold or share storage.",
    };
  }
  if (isAppOwner(row.discord_id)) return OPEN_ACCESS;
  if (!row.handle_verified_at) {
    return {
      canManage: false,
      reason: "Verify your RSI handle on your Profile to hold or share storage.",
    };
  }
  const sid = activeOrgSid(row);
  // Personal mode — no org selected.
  if (!sid) return OPEN_ACCESS;

  if (!row.org_member) {
    return {
      canManage: false,
      reason:
        "Only verified org members can manage storage in org view. Switch to Personal or pick an org you belong to.",
    };
  }
  if (isStale(row.org_checked_at)) {
    return {
      canManage: false,
      reason: "Your org check is out of date. Re-check it on the Org page.",
    };
  }
  const appOrg = await getAppOrg(sid);
  if (appOrg) {
    const perms = await permissionsForRank(sid, row.org_rank);
    if (perms && !perms.canManageStorage) {
      return {
        canManage: false,
        reason: `Your rank (${row.org_rank ?? "unknown"}) cannot manage storage in ${sid}.`,
      };
    }
  }
  return OPEN_ACCESS;
}

export async function currentAccess(): Promise<HoldingAccess> {
  if (!authEnabled()) return OPEN_ACCESS;
  return accessFor(await currentAccount());
}

/** Throws the reason when the signed-in user may not change holdings. */
export async function requireHoldingAccess(): Promise<void> {
  const access = await currentAccess();
  if (!access.canManage) throw new Error(access.reason ?? "Not allowed.");
}
