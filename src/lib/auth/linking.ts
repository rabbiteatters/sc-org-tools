import { sharedSql } from "@/lib/db";
import { takeToken } from "@/lib/rate-limit";
import {
  bioHasCode,
  checkOrgMembership,
  configuredOrgSid,
  evaluateOrg,
  fetchCitizenOrganizations,
  fetchProfile,
  RSI_FAILURE_MESSAGES,
  type OrgCheck,
} from "@/lib/rsi/client";
import { HANDLE_PATTERN, SID_PATTERN } from "@/lib/rsi/parse";
import {
  applyOrgListCheck,
  CODE_TTL_HOURS,
  newVerificationCode,
  type AccountRow,
} from "./accounts";
import { isAppOwner } from "./app-owner";
import {
  canEditOrgManageConfig,
  canInitializeOrg,
  getAppOrg,
  initializeOrg,
  saveOrgLocations as persistOrgLocations,
  saveRankPermissions as persistRankPermissions,
} from "./orgs";
import type { RankPermissionRow } from "./org-permissions";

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

  const owner = await sharedSql<{ discord_id: string; handle_verified_at: string | null }>(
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
  await sharedSql(
    `update member_accounts
     set rsi_handle = null, verification_code = null, verification_issued_at = null,
         updated_at = now()
     where lower(rsi_handle) = $1 and discord_id <> $2 and handle_verified_at is null`,
    [lower, row.discord_id],
  );
  try {
    await sharedSql(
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
    await sharedSql(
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
    await sharedSql(
      `update member_accounts
       set org_member = false, org_status = $2, org_rank = null,
           org_checked_at = now(), updated_at = now()
       where discord_id = $1`,
      [row.discord_id, check.status],
    );
  } else if (check.status === "not_configured") {
    // Still stamp last-checked so the Account UI never shows "never" after a
    // successful verify when only the org list (not ORG_SID) was used.
    await sharedSql(
      `update member_accounts
       set org_checked_at = now(), updated_at = now()
       where discord_id = $1`,
      [row.discord_id],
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
      return "No organisation is selected yet. Pick one from your RSI memberships.";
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
    await sharedSql(
      `update member_accounts
       set rsi_handle = $2, verification_code = null, verification_issued_at = null,
           handle_verified_at = now(), org_member = false, org_status = null,
           org_rank = null, org_checked_at = null, selected_org_sid = $3,
           updated_at = now()
       where discord_id = $1`,
      [row.discord_id, canonical, sid],
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "That handle was just verified by another account." };
    }
    throw error;
  }

  // Stamp last-checked from the public org list whenever it loads successfully.
  const orgs = await fetchCitizenOrganizations(canonical, { fresh: true });
  if (orgs.ok) {
    const updated: AccountRow = {
      ...row,
      rsi_handle: canonical,
      handle_verified_at: new Date().toISOString(),
      selected_org_sid: sid,
      verification_code: null,
      verification_issued_at: null,
    };
    await applyOrgListCheck(updated, orgs.value);
  } else {
    const check = await evaluateOrg(canonical, profile.value, { sid, fresh: true });
    await saveOrgCheck(row, check);
  }

  const check = sid
    ? await evaluateOrg(canonical, profile.value, { sid, fresh: true })
    : ({ status: "not_configured" } as OrgCheck);
  if (sid) await saveOrgCheck(row, check);

  return {
    ok: true,
    notice: `Handle ${canonical} verified. ${describeOrgCheck(check, sid)}`,
  };
}

export async function recheckOrg(row: AccountRow, sid: string | null): Promise<LinkResult> {
  if (!row.handle_verified_at || !row.rsi_handle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const checkedAt = row.org_checked_at ? new Date(row.org_checked_at).getTime() : 0;
  const wait = recheckCooldownMs() - (Date.now() - checkedAt);
  if (wait > 0) {
    return { ok: false, error: `Checked just now. Try again in ${Math.ceil(wait / 1000)}s.` };
  }
  const limited = throttle(row);
  if (limited) return limited;

  const activeSid = sid ?? row.selected_org_sid;
  if (activeSid && activeSid !== row.selected_org_sid) {
    await sharedSql(
      `update member_accounts set selected_org_sid = $2, updated_at = now()
       where discord_id = $1`,
      [row.discord_id, activeSid],
    );
  }

  // Always refresh the public org list and stamp last-checked on success.
  const orgs = await fetchCitizenOrganizations(row.rsi_handle, { fresh: true });
  if (orgs.ok) {
    const next = await applyOrgListCheck(
      { ...row, selected_org_sid: activeSid ?? row.selected_org_sid },
      orgs.value,
    );
    if (!activeSid) {
      return {
        ok: true,
        notice: next.org_member
          ? `Confirmed: ${row.rsi_handle} — organisations refreshed from RSI.`
          : `Confirmed: ${row.rsi_handle} organisations refreshed (none public).`,
      };
    }
    const stillIn = orgs.value.some(
      (org) =>
        org.sid && org.sid.toUpperCase() === activeSid.toUpperCase() && !org.hidden,
    );
    if (!stillIn) {
      return {
        ok: true,
        notice: `Confirmed: ${row.rsi_handle} is not listed in ${activeSid} on RSI.`,
      };
    }
  }

  if (!activeSid) {
    await saveOrgCheck(row, { status: "not_configured" });
    return { ok: true, notice: describeOrgCheck({ status: "not_configured" }, null) };
  }

  const profile = await fetchProfile(row.rsi_handle, { fresh: true });
  if (!profile.ok) {
    const failed = await checkOrgMembership(row.rsi_handle, { fresh: true });
    await saveOrgCheck(row, failed);
    return { ok: false, error: describeOrgCheck(failed, activeSid) };
  }
  const evaluated = await evaluateOrg(row.rsi_handle, profile.value, {
    sid: activeSid,
    fresh: true,
  });
  await saveOrgCheck(row, evaluated);
  const message = describeOrgCheck(evaluated, activeSid);
  return evaluated.status === "member" || evaluated.status === "not_member"
    ? { ok: true, notice: message }
    : { ok: false, error: message };
}

export async function selectOrg(row: AccountRow, sidRaw: string): Promise<LinkResult> {
  if (!row.handle_verified_at || !row.rsi_handle) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const sid = sidRaw.trim().toUpperCase();
  const limited = throttle(row);
  if (limited) return limited;

  // Empty selection = personal mode (tools work without an org).
  if (!sid) {
    await sharedSql(
      `update member_accounts
       set selected_org_sid = null, updated_at = now()
       where discord_id = $1`,
      [row.discord_id],
    );
    return { ok: true, notice: "Switched to personal mode." };
  }

  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Choose a valid organisation SID." };
  }

  const orgs = await fetchCitizenOrganizations(row.rsi_handle, { fresh: false });
  if (!orgs.ok) return { ok: false, error: orgs.message };
  const hit = orgs.value.find(
    (org) => org.sid && org.sid.toUpperCase() === sid && !org.hidden,
  );
  if (!hit) {
    return {
      ok: false,
      error: `${row.rsi_handle} is not listed in ${sid} on RSI.`,
    };
  }

  await sharedSql(
    `update member_accounts
     set selected_org_sid = $2, org_member = true, org_status = 'member',
         org_rank = $3, org_checked_at = now(), updated_at = now()
     where discord_id = $1`,
    [row.discord_id, sid, hit.rank],
  );
  const appOrg = await getAppOrg(sid);
  return {
    ok: true,
    notice: appOrg
      ? `Org view: ${sid}${hit.rank ? ` · ${hit.rank}` : ""}.`
      : `Org view: ${sid}${hit.rank ? ` · ${hit.rank}` : ""}. Initialize it to load members and ranks.`,
  };
}

export async function initSelectedOrg(
  row: AccountRow,
  sidRaw?: string | null,
): Promise<LinkResult> {
  const owner = isAppOwner(row.discord_id);
  if (!owner && (!row.handle_verified_at || !row.rsi_handle)) {
    return { ok: false, error: "Verify your RSI handle first." };
  }
  const sid =
    sidRaw?.trim().toUpperCase() ||
    row.selected_org_sid?.trim().toUpperCase() ||
    configuredOrgSid();
  if (!sid) {
    return { ok: false, error: "Select an organisation first." };
  }
  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Enter a valid organisation SID." };
  }
  const limited = throttle(row);
  if (limited) return limited;

  let orgName: string | null = null;
  let memberRank: string | null = row.org_rank;
  let isMember = Boolean(row.org_member);

  if (row.rsi_handle) {
    const orgs = await fetchCitizenOrganizations(row.rsi_handle);
    if (!orgs.ok) return { ok: false, error: orgs.message };
    const hit = orgs.value.find(
      (org) => org.sid && org.sid.toUpperCase() === sid && !org.hidden,
    );
    if (!hit && !owner) {
      return { ok: false, error: `You must be a member of ${sid} to initialize it.` };
    }
    if (hit) {
      orgName = hit.name;
      memberRank = hit.rank;
      isMember = true;
      if (row.selected_org_sid?.toUpperCase() !== sid) {
        await sharedSql(
          `update member_accounts
           set selected_org_sid = $2, org_member = true, org_status = 'member',
               org_rank = $3, org_checked_at = now(), updated_at = now()
           where discord_id = $1`,
          [row.discord_id, sid, hit.rank],
        );
      }
    }
  }

  const already = await getAppOrg(sid);
  const allowed = already
    ? await canEditOrgManageConfig(row.discord_id, sid, memberRank, {
        orgMember: isMember || owner,
      })
    : await canInitializeOrg(row.discord_id, sid, {
        orgMember: isMember || owner,
      });
  if (!allowed) {
    return {
      ok: false,
      error: already
        ? "Only the highest two ranks (or the app owner) can re-sync org configuration."
        : "You must be a member of this organisation to initialize it.",
    };
  }

  if ((owner || isMember) && row.selected_org_sid?.toUpperCase() !== sid) {
    await sharedSql(
      `update member_accounts
       set selected_org_sid = $2, org_member = true, org_status = 'member',
           org_rank = coalesce($3, org_rank), org_checked_at = now(), updated_at = now()
       where discord_id = $1`,
      [row.discord_id, sid, memberRank],
    );
  }

  const result = await initializeOrg(sid, orgName);
  return result.ok
    ? { ok: true, notice: result.notice }
    : { ok: false, error: result.error };
}

export async function updateRankPermissions(
  row: AccountRow,
  ranks: RankPermissionRow[],
  sidRaw?: string | null,
): Promise<LinkResult> {
  const sid =
    sidRaw?.trim().toUpperCase() || row.selected_org_sid?.trim().toUpperCase();
  if (!sid) return { ok: false, error: "Select an organisation first." };
  const allowed = await canEditOrgManageConfig(row.discord_id, sid, row.org_rank, {
    orgMember: row.org_member || isAppOwner(row.discord_id),
  });
  if (!allowed) {
    return {
      ok: false,
      error: "Only the highest two ranks (or the app owner) can edit rank permissions.",
    };
  }
  const result = await persistRankPermissions(sid, ranks);
  return result.ok
    ? { ok: true, notice: result.notice }
    : { ok: false, error: result.error };
}

export async function updateOrgLocations(
  row: AccountRow,
  sidRaw: string,
  fields: { homeLocation?: string | null; defaultRefineryLocation?: string | null },
): Promise<LinkResult> {
  const sid = sidRaw.trim().toUpperCase();
  if (!sid) return { ok: false, error: "Organisation SID required." };
  const allowed = await canEditOrgManageConfig(row.discord_id, sid, row.org_rank, {
    orgMember: row.org_member || isAppOwner(row.discord_id),
  });
  if (!allowed) {
    return {
      ok: false,
      error: "Only the highest two ranks (or the app owner) can edit org locations.",
    };
  }
  const result = await persistOrgLocations(sid, fields);
  return result.ok
    ? { ok: true, notice: result.notice }
    : { ok: false, error: result.error };
}

export async function unlinkHandle(row: AccountRow): Promise<LinkResult> {
  await sharedSql(
    `update member_accounts
     set rsi_handle = null, verification_code = null, verification_issued_at = null,
         handle_verified_at = null, org_member = false, org_status = null,
         org_rank = null, org_checked_at = null, selected_org_sid = null,
         updated_at = now()
     where discord_id = $1`,
    [row.discord_id],
  );
  return { ok: true, notice: "RSI handle unlinked." };
}
