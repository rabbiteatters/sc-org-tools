import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { authConfig, authEnabled, missingAuthEnv, orgCheckMaxAgeHours } from "./config";
import { avatarUrl, type DiscordUser, type GuildMember } from "./discord";
import { currentDiscordId } from "./session";
import {
  configuredOrgSid,
  configuredOrgSids,
  fetchCitizenOrganizations,
} from "@/lib/rsi/client";
import type {
  AccountOrg,
  AccountState,
  AccountView,
  HoldingAccess,
  OrgStatus,
} from "./account-types";
import { OPEN_ACCESS } from "./account-types";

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
};

const COLUMNS = `id, discord_id, discord_username, discord_global_name, avatar,
  guild_member, discord_roles, rsi_handle, verification_code,
  verification_issued_at, handle_verified_at, org_member, org_status,
  org_checked_at, org_rank`;

export const CODE_TTL_HOURS = 24;
export { newVerificationCode } from "@/lib/verification-code";

export async function getAccountByDiscordId(discordId: string): Promise<AccountRow | null> {
  const rows = await sql<AccountRow>(
    `select ${COLUMNS} from member_accounts where discord_id = $1`,
    [discordId],
  );
  return rows[0] ?? null;
}

export async function currentAccount(): Promise<AccountRow | null> {
  const discordId = await currentDiscordId();
  return discordId ? getAccountByDiscordId(discordId) : null;
}

export async function upsertLogin(
  user: DiscordUser,
  guild: GuildMember | null,
): Promise<AccountRow> {
  const rows = await sql<AccountRow>(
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
  };
}

async function orgsForHandle(handle: string): Promise<AccountOrg[]> {
  const configured = new Set(configuredOrgSids());
  const result = await fetchCitizenOrganizations(handle);
  if (!result.ok) return [];
  return result.value
    .filter((org) => org.sid)
    .map((org) => {
      const sid = org.sid!.toUpperCase();
      return {
        sid,
        name: org.name,
        rank: org.rank,
        main: org.main,
        configured: configured.has(sid),
      };
    });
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
  const row = await currentAccount();
  const account = row ? toView(row) : null;
  if (account?.handleVerified && account.rsiHandle) {
    account.orgs = await orgsForHandle(account.rsiHandle);
  }
  return {
    enabled: true,
    missing: [],
    guildRequired: config.guildId !== null,
    orgSid,
    account,
  };
}

/**
 * Storage sharing and holder features are for verified org members. Without
 * Discord login configured the app is open, as it was before.
 */
export function accessFor(row: AccountRow | null): HoldingAccess {
  if (!authEnabled()) return OPEN_ACCESS;
  if (!row) {
    return {
      canManage: false,
      reason: "Sign in with Discord and verify your RSI handle to hold or share storage.",
    };
  }
  if (!row.handle_verified_at) {
    return {
      canManage: false,
      reason: "Verify your RSI handle on the Account page to hold or share storage.",
    };
  }
  if (configuredOrgSid()) {
    if (!row.org_member) {
      return {
        canManage: false,
        reason: "Only verified org members can hold or share storage. Check your org status on the Account page.",
      };
    }
    if (isStale(row.org_checked_at)) {
      return {
        canManage: false,
        reason: "Your org check is out of date. Re-check it on the Account page.",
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
