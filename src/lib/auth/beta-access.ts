import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { isAppOwner } from "./app-owner";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type BetaInviteCode = {
  id: string;
  code: string;
  label: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
  exhausted: boolean;
};

export type BetaAccessGrant = {
  discordId: string;
  inviteCodeId: string | null;
  grantedAt: string;
  revokedAt: string | null;
};

type InviteRow = {
  id: string;
  code: string;
  label: string | null;
  max_redemptions: number | null;
  redemption_count: number;
  created_by: string;
  created_at: string;
  revoked_at: string | null;
};

type GrantRow = {
  discord_id: string;
  invite_code_id: string | null;
  granted_at: string;
  revoked_at: string | null;
};

function randomCodeSegment(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return out;
}

/** Normalize invite codes for lookup (trim + uppercase). */
export function normalizeBetaCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function newBetaInviteCode(): string {
  return `BETA-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
}

function mapInvite(row: InviteRow): BetaInviteCode {
  const max = row.max_redemptions;
  const exhausted =
    row.revoked_at !== null ||
    (max !== null && row.redemption_count >= max);
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    maxRedemptions: max,
    redemptionCount: row.redemption_count,
    createdBy: row.created_by,
    createdAt: row.created_at,
    revokedAt: row.revoked_at,
    exhausted,
  };
}

function mapGrant(row: GrantRow): BetaAccessGrant {
  return {
    discordId: row.discord_id,
    inviteCodeId: row.invite_code_id,
    grantedAt: row.granted_at,
    revokedAt: row.revoked_at,
  };
}

/** Owner always allowed; others need an active grant row. */
export async function hasBetaAccess(discordId: string | null | undefined): Promise<boolean> {
  if (!discordId) return false;
  if (isAppOwner(discordId)) return true;
  const rows = await sql<GrantRow>(
    `select discord_id, invite_code_id, granted_at, revoked_at
     from beta_access_grants
     where discord_id = $1 and revoked_at is null
     limit 1`,
    [discordId],
  );
  return rows.length > 0;
}

export async function getBetaGrant(
  discordId: string,
): Promise<BetaAccessGrant | null> {
  const rows = await sql<GrantRow>(
    `select discord_id, invite_code_id, granted_at, revoked_at
     from beta_access_grants
     where discord_id = $1
     limit 1`,
    [discordId],
  );
  return rows[0] ? mapGrant(rows[0]) : null;
}

export async function listBetaInviteCodes(): Promise<BetaInviteCode[]> {
  const rows = await sql<InviteRow>(
    `select id, code, label, max_redemptions, redemption_count,
            created_by, created_at, revoked_at
     from beta_invite_codes
     order by created_at desc`,
  );
  return rows.map(mapInvite);
}

export async function listActiveBetaGrants(): Promise<BetaAccessGrant[]> {
  const rows = await sql<GrantRow>(
    `select discord_id, invite_code_id, granted_at, revoked_at
     from beta_access_grants
     where revoked_at is null
     order by granted_at desc`,
  );
  return rows.map(mapGrant);
}

export async function createBetaInviteCode(input: {
  createdBy: string;
  label?: string | null;
  /** null = unlimited reusable; 1 = one-time. */
  maxRedemptions?: number | null;
  code?: string | null;
}): Promise<{ ok: true; invite: BetaInviteCode } | { ok: false; error: string }> {
  if (!isAppOwner(input.createdBy)) {
    return { ok: false, error: "Only the app owner can create beta invite codes." };
  }
  const max =
    input.maxRedemptions === undefined
      ? null
      : input.maxRedemptions === null
        ? null
        : Math.floor(input.maxRedemptions);
  if (max !== null && (Number.isNaN(max) || max < 1)) {
    return { ok: false, error: "Max redemptions must be at least 1, or unlimited." };
  }
  const code = normalizeBetaCode(input.code?.trim() || newBetaInviteCode());
  if (code.length < 6) {
    return { ok: false, error: "Invite code is too short." };
  }
  const label = input.label?.trim() || null;
  try {
    const rows = await sql<InviteRow>(
      `insert into beta_invite_codes (
         id, code, label, max_redemptions, created_by
       ) values ($1, $2, $3, $4, $5)
       returning id, code, label, max_redemptions, redemption_count,
                 created_by, created_at, revoked_at`,
      [randomUUID(), code, label, max, input.createdBy],
    );
    return { ok: true, invite: mapInvite(rows[0]!) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique|duplicate/i.test(message)) {
      return { ok: false, error: "That invite code already exists." };
    }
    throw error;
  }
}

export async function revokeBetaInviteCode(input: {
  actorDiscordId: string;
  inviteId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAppOwner(input.actorDiscordId)) {
    return { ok: false, error: "Only the app owner can revoke beta invite codes." };
  }
  const rows = await sql<{ id: string }>(
    `update beta_invite_codes
     set revoked_at = coalesce(revoked_at, now())
     where id = $1
     returning id`,
    [input.inviteId],
  );
  if (!rows[0]) return { ok: false, error: "Invite code not found." };
  return { ok: true };
}

export async function revokeBetaAccess(input: {
  actorDiscordId: string;
  targetDiscordId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAppOwner(input.actorDiscordId)) {
    return { ok: false, error: "Only the app owner can revoke beta access." };
  }
  if (isAppOwner(input.targetDiscordId)) {
    return { ok: false, error: "The app owner always has beta access." };
  }
  const rows = await sql<{ discord_id: string }>(
    `update beta_access_grants
     set revoked_at = coalesce(revoked_at, now())
     where discord_id = $1
     returning discord_id`,
    [input.targetDiscordId],
  );
  if (!rows[0]) return { ok: false, error: "No beta grant for that user." };
  return { ok: true };
}

/**
 * Redeem an invite code for the signed-in Discord user.
 * Reusable codes stay active until revoked / maxed; one-time codes exhaust after use.
 */
export async function redeemBetaInviteCode(input: {
  discordId: string;
  code: string;
}): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  if (isAppOwner(input.discordId)) {
    return { ok: true, notice: "App owner already has beta access." };
  }
  const code = normalizeBetaCode(input.code);
  if (!code) return { ok: false, error: "Enter a beta invite code." };

  const existing = await getBetaGrant(input.discordId);
  if (existing && !existing.revokedAt) {
    return { ok: true, notice: "You already have beta access." };
  }

  const invites = await sql<InviteRow>(
    `select id, code, label, max_redemptions, redemption_count,
            created_by, created_at, revoked_at
     from beta_invite_codes
     where lower(code) = lower($1)
     limit 1`,
    [code],
  );
  const invite = invites[0];
  if (!invite || invite.revoked_at) {
    return { ok: false, error: "That invite code is invalid or revoked." };
  }
  if (
    invite.max_redemptions !== null &&
    invite.redemption_count >= invite.max_redemptions
  ) {
    return { ok: false, error: "That invite code has no redemptions left." };
  }

  // Claim a redemption slot, then upsert the grant.
  const claimed = await sql<InviteRow>(
    `update beta_invite_codes
     set redemption_count = redemption_count + 1
     where id = $1
       and revoked_at is null
       and (max_redemptions is null or redemption_count < max_redemptions)
     returning id, code, label, max_redemptions, redemption_count,
               created_by, created_at, revoked_at`,
    [invite.id],
  );
  if (!claimed[0]) {
    return { ok: false, error: "That invite code has no redemptions left." };
  }

  await sql(
    `insert into beta_access_grants (discord_id, invite_code_id, granted_at, revoked_at)
     values ($1, $2, now(), null)
     on conflict (discord_id) do update set
       invite_code_id = excluded.invite_code_id,
       granted_at = now(),
       revoked_at = null`,
    [input.discordId, invite.id],
  );

  return { ok: true, notice: "Beta access unlocked. Use the Beta toggle to open the test build." };
}
