import { sql } from "@/lib/db";
import { takeToken } from "@/lib/rate-limit";
import {
  bioHasCode,
  checkOrgMembership,
  evaluateOrg,
  fetchProfile,
  RSI_FAILURE_MESSAGES,
  type OrgCheck,
} from "@/lib/rsi/client";
import { HANDLE_PATTERN } from "@/lib/rsi/parse";
import {
  CODE_TTL_HOURS,
  newVerificationCode,
  type AccountRow,
} from "./accounts";

export type LinkResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

function recheckCooldownMs(): number {
  const seconds = Number(process.env.ORG_RECHECK_COOLDOWN_SECONDS);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 30_000;
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === "23505" || /duplicate key|unique constraint/i.test(e?.message ?? "");
}

function throttle(row: AccountRow): LinkResult | null {
  const limit = takeToken(`rsi-user:${row.discord_id}`, 8, 5 * 60_000);
  if (limit.ok) return null;
  return {
    ok: false,
    error: `Too many RSI checks. Try again in ${limit.retryAfterSeconds}s.`,
  };
}

export async function claimHandle(row: AccountRow, input: string): Promise<LinkResult> {
  const handle = input.trim();
  if (!HANDLE_PATTERN.test(handle)) {
    return {
      ok: false,
      error: "Enter your RSI handle: 3 to 30 letters, digits, dashes or underscores.",
    };
  }
  if (row.handle_verified_at) {
    return { ok: false, error: "A handle is already verified. Unlink it first to use another." };
  }
  const lower = handle.toLowerCase();
  const sameHandle = row.rsi_handle?.toLowerCase() === lower;
  const issuedAt = row.verification_issued_at
    ? new Date(row.verification_issued_at).getTime()
    : 0;
  const codeFresh = Date.now() - issuedAt < CODE_TTL_HOURS * 3_600_000;
  if (sameHandle && row.verification_code && codeFresh) {
    return { ok: true, notice: "Your code is unchanged. Paste it into your RSI bio." };
  }

  const owner = await sql<{ discord_id: string; handle_verified_at: string | null }>(
    `select discord_id, handle_verified_at from member_accounts
     where lower(rsi_handle) = $1 and discord_id <> $2`,
    [lower, row.discord_id],
  );
  if (owner.some((other) => other.handle_verified_at)) {
    return {
      ok: false,
      error: "That handle is already verified by another Discord account.",
    };
  }
  // An unverified claim is only a pending request: whoever proves ownership wins.
  await sql(
    `update member_accounts
     set rsi_handle = null, verification_code = null, verification_issued_at = null,
         updated_at = now()
     where lower(rsi_handle) = $1 and discord_id <> $2 and handle_verified_at is null`,
    [lower, row.discord_id],
  );
  try {
    await sql(
      `update member_accounts
       set rsi_handle = $2, verification_code = $3, verification_issued_at = now(),
           updated_at = now()
       where discord_id = $1`,
      [row.discord_id, handle, newVerificationCode()],
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "That handle is already linked to another account." };
    }
    throw error;
  }
  return { ok: true, notice: "Code issued. Paste it into your RSI profile bio, then verify." };
}

async function saveOrgCheck(row: AccountRow, check: OrgCheck): Promise<void> {
  if (check.status === "member") {
    await sql(
      `update member_accounts
       set org_member = true, org_status = 'member', org_rank = $2,
           org_checked_at = now(), updated_at = now()
       where discord_id = $1`,
      [row.discord_id, check.rank],
    );
  } else if (
    check.status === "not_member" ||
    check.status === "hidden" ||
    check.status === "not_found"
  ) {
    await sql(
      `update member_accounts
       set org_member = false, org_status = $2, org_rank = null,
           org_checked_at = now(), updated_at = now()
       where discord_id = $1`,
      [row.discord_id, check.status],
    );
  }
}

export function describeOrgCheck(check: OrgCheck, sid: string | null): string {
  const org = sid ?? "the org";
  switch (check.status) {
    case "member":
      return `Confirmed: member of ${org}${check.rank ? ` (rank ${check.rank})` : ""}.`;
    case "not_member":
      return check.mainOrgSid
        ? `Not a member of ${org}. Your main org on RSI is ${check.mainOrgSid}.`
        : `Not a member of ${org} on RSI.`;
    case "hidden":
      return `Could not confirm ${org}: your main organization is redacted on RSI. Make it public in your RSI account privacy settings, then re-check.`;
    case "not_found":
      return RSI_FAILURE_MESSAGES.not_found;
    case "not_configured":
      return "No organisation is configured on this server (ORG_SID), so only the handle is verified.";
    default:
      return check.message;
  }
}

export async function verifyHandle(row: AccountRow, sid: string | null): Promise<LinkResult> {
  if (row.handle_verified_at) return { ok: true, notice: "Handle already verified." };
  if (!row.rsi_handle || !row.verification_code) {
    return { ok: false, error: "Enter your RSI handle first to get a code." };
  }
  const issuedAt = row.verification_issued_at
    ? new Date(row.verification_issued_at).getTime()
    : 0;
  if (Date.now() - issuedAt > CODE_TTL_HOURS * 3_600_000) {
    return { ok: false, error: "That code expired. Submit your handle again for a new one." };
  }
  const limited = throttle(row);
  if (limited) return limited;

  const profile = await fetchProfile(row.rsi_handle, { fresh: true });
  if (!profile.ok) return { ok: false, error: profile.message };
  const canonical = profile.value.handle ?? row.rsi_handle;
  if (canonical.toLowerCase() !== row.rsi_handle.toLowerCase()) {
    return { ok: false, error: "RSI returned a different citizen than the handle you entered." };
  }
  if (!bioHasCode(profile.value.bio, row.verification_code)) {
    return {
      ok: false,
      error: `Code ${row.verification_code} was not found in the bio of ${canonical}. Save your RSI profile, wait a minute (RSI can be slow to update) and try again.`,
    };
  }
  try {
    await sql(
      `update member_accounts
       set rsi_handle = $2, verification_code = null, verification_issued_at = null,
           handle_verified_at = now(), org_member = false, org_status = null,
           org_rank = null, org_checked_at = null, updated_at = now()
       where discord_id = $1`,
      [row.discord_id, canonical],
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "That handle was just verified by another account." };
    }
    throw error;
  }
  const check = await evaluateOrg(canonical, profile.value, { sid, fresh: true });
  await saveOrgCheck(row, check);
  return { ok: true, notice: `Handle ${canonical} verified. ${describeOrgCheck(check, sid)}` };
}

export async function recheckOrg(row: AccountRow, sid: string | null): Promise<LinkResult> {
  if (!row.handle_verified_at || !row.rsi_handle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  if (!sid) {
    return { ok: false, error: describeOrgCheck({ status: "not_configured" }, sid) };
  }
  const checkedAt = row.org_checked_at ? new Date(row.org_checked_at).getTime() : 0;
  const wait = recheckCooldownMs() - (Date.now() - checkedAt);
  if (wait > 0) {
    return { ok: false, error: `Checked just now. Try again in ${Math.ceil(wait / 1000)}s.` };
  }
  const limited = throttle(row);
  if (limited) return limited;
  const check = await checkOrgMembership(row.rsi_handle, { fresh: true });
  await saveOrgCheck(row, check);
  const message = describeOrgCheck(check, sid);
  return check.status === "member" || check.status === "not_member"
    ? { ok: true, notice: message }
    : { ok: false, error: message };
}

export async function unlinkHandle(row: AccountRow): Promise<LinkResult> {
  await sql(
    `update member_accounts
     set rsi_handle = null, verification_code = null, verification_issued_at = null,
         handle_verified_at = null, org_member = false, org_status = null,
         org_rank = null, org_checked_at = null, updated_at = now()
     where discord_id = $1`,
    [row.discord_id],
  );
  return { ok: true, notice: "RSI handle unlinked." };
}
