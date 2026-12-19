import { randomBytes, randomUUID } from "node:crypto";
import { sharedSql } from "@/lib/db";
import { isAppOwner } from "./app-owner";
import { formatAccessDuration } from "./beta-access-duration";
import { normalizeBetaCode } from "./beta-invite-path";

export {
  betaInviteHref,
  invitePath,
  isBetaInvitePathname,
  normalizeBetaCode,
} from "./beta-invite-path";

export {
  BETA_ACCESS_DURATION_PRESETS,
  formatAccessDuration,
} from "./beta-access-duration";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type BetaInviteCode = {
  id: string;
  code: string;
  label: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  /** Seconds of access after redeem; null = permanent. */
  accessDurationSeconds: number | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
  exhausted: boolean;
};

export type BetaAccessGrant = {
  discordId: string;
  inviteCodeId: string | null;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  /** True when expires_at is in the past (even if not yet revoked). */
  expired: boolean;
};

export type BetaRenewRequest = {
  discordId: string;
  inviteCodeId: string | null;
  requestedAt: string;
};

/** Signed-in user's current beta standing, including a revoked invite. */
export type BetaAccessStanding = {
  allowed: boolean;
  /** True when this user redeemed a code that (or whose grant) was revoked. */
  revoked: boolean;
  renewRequested: boolean;
};

type InviteRow = {
  id: string;
  code: string;
  label: string | null;
  max_redemptions: number | null;
  redemption_count: number;
  access_duration_seconds: number | null;
  created_by: string;
  created_at: string;
  revoked_at: string | null;
};

type GrantRow = {
  discord_id: string;
  invite_code_id: string | null;
  granted_at: string;
  expires_at: string | null;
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

export function newBetaInviteCode(): string {
  return `BETA-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
}

function isExpiredAt(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  return !Number.isNaN(t) && t <= now;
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
    accessDurationSeconds: row.access_duration_seconds,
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
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    expired: isExpiredAt(row.expires_at),
  };
}

const INVITE_SELECT = `id, code, label, max_redemptions, redemption_count,
            access_duration_seconds, created_by, created_at, revoked_at`;

const GRANT_SELECT = `discord_id, invite_code_id, granted_at, expires_at, revoked_at`;

/** Owner always allowed; others need a non-revoked, non-expired grant. */
export async function hasBetaAccess(discordId: string | null | undefined): Promise<boolean> {
  if (!discordId) return false;
  const id = String(discordId);
  if (isAppOwner(id)) return true;
  const rows = await sharedSql<GrantRow>(
    `select ${GRANT_SELECT}
     from beta_access_grants
     where discord_id = $1
       and revoked_at is null
       and (expires_at is null or expires_at > now())
     limit 1`,
    [id],
  );
  return rows.length > 0;
}

async function pendingRenewRequested(discordId: string): Promise<boolean> {
  try {
    const rows = await sharedSql<{ discord_id: string }>(
      `select discord_id
       from beta_access_renew_requests
       where discord_id = $1
         and resolved_at is null
       limit 1`,
      [discordId],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * Access plus whether this user should see Revoked after their invite was pulled.
 * Never-invited and duration-expired users are not marked revoked.
 */
export async function getBetaAccessStanding(
  discordId: string | null | undefined,
): Promise<BetaAccessStanding> {
  if (!discordId) return { allowed: false, revoked: false, renewRequested: false };
  const id = String(discordId);
  if (isAppOwner(id)) return { allowed: true, revoked: false, renewRequested: false };
  const allowed = await hasBetaAccess(id);
  if (allowed) return { allowed: true, revoked: false, renewRequested: false };
  const grant = await getBetaGrant(id);
  // Code revoke also marks the grant revoked; a later approved renew clears that.
  const revoked = Boolean(grant?.revokedAt);
  return {
    allowed: false,
    revoked,
    renewRequested: revoked ? await pendingRenewRequested(id) : false,
  };
}

export async function getBetaGrant(
  discordId: string,
): Promise<BetaAccessGrant | null> {
  const rows = await sharedSql<GrantRow>(
    `select ${GRANT_SELECT}
     from beta_access_grants
     where discord_id = $1
     limit 1`,
    [discordId],
  );
  return rows[0] ? mapGrant(rows[0]) : null;
}

export async function listBetaInviteCodes(): Promise<BetaInviteCode[]> {
  const rows = await sharedSql<InviteRow>(
    `select ${INVITE_SELECT}
     from beta_invite_codes
     where revoked_at is null
     order by created_at desc`,
  );
  return rows.map(mapInvite);
}

export async function listPendingBetaRenewRequests(): Promise<BetaRenewRequest[]> {
  const rows = await sharedSql<{
    discord_id: string;
    invite_code_id: string | null;
    requested_at: string;
  }>(
    `select discord_id, invite_code_id, requested_at
     from beta_access_renew_requests
     where resolved_at is null
     order by requested_at desc`,
  );
  return rows.map((row) => ({
    discordId: row.discord_id,
    inviteCodeId: row.invite_code_id,
    requestedAt: row.requested_at,
  }));
}

async function resolveRenewRequest(discordId: string): Promise<void> {
  await sharedSql(
    `update beta_access_renew_requests
     set resolved_at = coalesce(resolved_at, now())
     where discord_id = $1
       and resolved_at is null`,
    [discordId],
  );
}

export async function listActiveBetaGrants(): Promise<BetaAccessGrant[]> {
  const rows = await sharedSql<GrantRow>(
    `select ${GRANT_SELECT}
     from beta_access_grants
     where revoked_at is null
       and (expires_at is null or expires_at > now())
     order by granted_at desc`,
  );
  return rows.map(mapGrant);
}

export async function createBetaInviteCode(input: {
  createdBy: string;
  label?: string | null;
  /** null = unlimited reusable; 1 = one-time. */
  maxRedemptions?: number | null;
  /** Seconds of access after redeem; null/omit = permanent. */
  accessDurationSeconds?: number | null;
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

  let duration: number | null = null;
  if (
    input.accessDurationSeconds !== undefined &&
    input.accessDurationSeconds !== null
  ) {
    duration = Math.floor(input.accessDurationSeconds);
    if (Number.isNaN(duration) || duration < 60) {
      return { ok: false, error: "Access duration must be at least 60 seconds, or permanent." };
    }
  }

  const code = normalizeBetaCode(input.code?.trim() || newBetaInviteCode());
  if (code.length < 6) {
    return { ok: false, error: "Invite code is too short." };
  }
  const label = input.label?.trim() || null;
  try {
    const rows = await sharedSql<InviteRow>(
      `insert into beta_invite_codes (
         id, code, label, max_redemptions, access_duration_seconds, created_by
       ) values ($1, $2, $3, $4, $5, $6)
       returning ${INVITE_SELECT}`,
      [randomUUID(), code, label, max, duration, input.createdBy],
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
  const rows = await sharedSql<{ id: string }>(
    `update beta_invite_codes
     set revoked_at = coalesce(revoked_at, now())
     where id = $1
     returning id`,
    [input.inviteId],
  );
  if (!rows[0]) return { ok: false, error: "Invite code not found." };
  await sharedSql(
    `update beta_access_grants
     set revoked_at = coalesce(revoked_at, now())
     where invite_code_id = $1
       and revoked_at is null`,
    [input.inviteId],
  );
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
  const rows = await sharedSql<{ discord_id: string }>(
    `update beta_access_grants
     set revoked_at = coalesce(revoked_at, now())
     where discord_id = $1
     returning discord_id`,
    [input.targetDiscordId],
  );
  if (!rows[0]) return { ok: false, error: "No beta grant for that user." };
  return { ok: true };
}

/** Signed-in user whose invite was revoked asks the owner to restore access. */
export async function requestBetaAccessRenew(input: {
  discordId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const standing = await getBetaAccessStanding(input.discordId);
  if (standing.allowed) {
    return { ok: false, error: "You already have beta access." };
  }
  if (!standing.revoked) {
    return { ok: false, error: "Only revoked beta access can request a renew." };
  }
  const grant = await getBetaGrant(input.discordId);
  await sharedSql(
    `insert into beta_access_renew_requests (
       discord_id, invite_code_id, requested_at, resolved_at
     ) values ($1, $2, now(), null)
     on conflict (discord_id) do update set
       invite_code_id = excluded.invite_code_id,
       requested_at = now(),
       resolved_at = null`,
    [input.discordId, grant?.inviteCodeId ?? null],
  );
  return { ok: true };
}

export async function approveBetaAccessRenew(input: {
  actorDiscordId: string;
  targetDiscordId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAppOwner(input.actorDiscordId)) {
    return { ok: false, error: "Only the app owner can approve a beta renew." };
  }
  if (isAppOwner(input.targetDiscordId)) {
    return { ok: false, error: "The app owner always has beta access." };
  }
  const pending = await sharedSql<{
    discord_id: string;
    invite_code_id: string | null;
  }>(
    `select discord_id, invite_code_id
     from beta_access_renew_requests
     where discord_id = $1
       and resolved_at is null
     limit 1`,
    [input.targetDiscordId],
  );
  if (!pending[0]) return { ok: false, error: "No renew request for that user." };

  const grant = await getBetaGrant(input.targetDiscordId);
  if (!grant) return { ok: false, error: "No beta grant for that user." };

  const inviteId = grant.inviteCodeId ?? pending[0].invite_code_id;
  let duration: number | null = null;
  if (inviteId) {
    const invites = await sharedSql<{ access_duration_seconds: number | null }>(
      `select access_duration_seconds from beta_invite_codes where id = $1 limit 1`,
      [inviteId],
    );
    duration = invites[0]?.access_duration_seconds ?? null;
  }

  await sharedSql(
    `update beta_access_grants
     set revoked_at = null,
         granted_at = now(),
         expires_at = case when $2::integer is null then null
           else now() + ($2::double precision * interval '1 second') end
     where discord_id = $1`,
    [input.targetDiscordId, duration],
  );
  await resolveRenewRequest(input.targetDiscordId);
  return { ok: true };
}

export async function dismissBetaAccessRenew(input: {
  actorDiscordId: string;
  targetDiscordId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isAppOwner(input.actorDiscordId)) {
    return { ok: false, error: "Only the app owner can dismiss a beta renew." };
  }
  const rows = await sharedSql<{ discord_id: string }>(
    `update beta_access_renew_requests
     set resolved_at = coalesce(resolved_at, now())
     where discord_id = $1
       and resolved_at is null
     returning discord_id`,
    [input.targetDiscordId],
  );
  if (!rows[0]) return { ok: false, error: "No renew request for that user." };
  return { ok: true };
}

/**
 * Redeem an invite code for the signed-in Discord user.
 * Sets expires_at from the code's access_duration_seconds (null = permanent).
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
  if (existing && !existing.revokedAt && !existing.expired) {
    return { ok: true, notice: "You already have beta access." };
  }

  const invites = await sharedSql<InviteRow>(
    `select ${INVITE_SELECT}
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

  const claimed = await sharedSql<InviteRow>(
    `update beta_invite_codes
     set redemption_count = redemption_count + 1
     where id = $1
       and revoked_at is null
       and (max_redemptions is null or redemption_count < max_redemptions)
     returning ${INVITE_SELECT}`,
    [invite.id],
  );
  if (!claimed[0]) {
    return { ok: false, error: "That invite code has no redemptions left." };
  }

  const duration = claimed[0].access_duration_seconds;
  await sharedSql(
    `insert into beta_access_grants (
       discord_id, invite_code_id, granted_at, expires_at, revoked_at
     ) values (
       $1, $2, now(),
       case when $3::integer is null then null
            else now() + ($3::double precision * interval '1 second') end,
       null
     )
     on conflict (discord_id) do update set
       invite_code_id = excluded.invite_code_id,
       granted_at = now(),
       expires_at = excluded.expires_at,
       revoked_at = null`,
    [input.discordId, invite.id, duration],
  );

  await resolveRenewRequest(input.discordId);

  const durationLabel = formatAccessDuration(duration);
  return {
    ok: true,
    notice:
      duration == null
        ? "Beta access unlocked. Use the Beta toggle to open the test build."
        : `Beta access unlocked for ${durationLabel}. Use the Beta toggle to open the test build.`,
  };
}
