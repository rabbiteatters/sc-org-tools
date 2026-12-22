import { SID_PATTERN } from "@/lib/rsi/parse";
import { normalizeOrgSid, RESERVED_PATH_SEGMENTS } from "@/lib/app-paths";
import { isAppOwner } from "./app-owner";
import { authEnabled } from "./config";
import {
  currentAccount,
  refreshVerifiedOrgs,
  type AccountRow,
} from "./accounts";
import { getAppOrg, listInitializedSids } from "./orgs";
import { sharedSql } from "@/lib/db";

export type OrgAccessResult =
  | { ok: true; sid: string; appInitialized: boolean }
  | {
      ok: false;
      sid: string;
      reason: string;
      code: "unauthenticated" | "unverified" | "forbidden" | "invalid";
    };

/**
 * Whether the signed-in user may open org-scoped tool URLs for `sid`.
 * Membership in that org (from the RSI org list) is required when auth is on.
 */
export async function accessOrgPath(
  sidRaw: string,
  row?: AccountRow | null,
): Promise<OrgAccessResult> {
  const lowered = sidRaw.trim().toLowerCase();
  const sid = normalizeOrgSid(sidRaw);
  if (!sid || RESERVED_PATH_SEGMENTS.has(lowered) || !SID_PATTERN.test(sid)) {
    return {
      ok: false,
      sid: sidRaw.trim().toUpperCase() || "?",
      reason: "That organisation path is not valid.",
      code: "invalid",
    };
  }

  const appOrg = await getAppOrg(sid);
  const appInitialized = Boolean(appOrg);

  if (!authEnabled()) {
    return { ok: true, sid, appInitialized };
  }

  let account = row === undefined ? await currentAccount() : row;
  if (!account) {
    return {
      ok: false,
      sid,
      reason: "Sign in with Discord and verify your RSI handle to open this organisation.",
      code: "unauthenticated",
    };
  }
  if (!account.handle_verified_at || !account.rsi_handle) {
    return {
      ok: false,
      sid,
      reason: "Verify your RSI handle on Profile before opening an organisation.",
      code: "unverified",
    };
  }

  if (isAppOwner(account.discord_id)) {
    return { ok: true, sid, appInitialized };
  }

  const refreshed = await refreshVerifiedOrgs(account);
  account = refreshed.row;
  const inOrg = refreshed.orgs.some((org) => org.sid.toUpperCase() === sid);

  if (!inOrg) {
    return {
      ok: false,
      sid,
      reason: `You are not listed as a member of ${sid} on RSI, so this organisation view is locked.`,
      code: "forbidden",
    };
  }

  return { ok: true, sid, appInitialized };
}

/** Persist selected org when the user opens an org-scoped URL they may access. */
export async function syncSelectedOrgFromPath(sid: string, discordId: string): Promise<void> {
  await sharedSql(
    `update member_accounts
     set selected_org_sid = $2, updated_at = now()
     where discord_id = $1 and (selected_org_sid is distinct from $2)`,
    [discordId, sid],
  );
}

export type OrgSearchHit = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  /** Present on the viewer's RSI org list. */
  member: boolean;
  /** Initialized in this app (`app_orgs`). */
  configured: boolean;
  memberCount: number | null;
  /** Public RSI org logo when available. */
  logoUrl?: string | null;
};

/** Search the viewer's orgs and app-initialized orgs by SID/name. */
export async function searchOrganisations(
  query: string,
  viewerOrgs: { sid: string; name: string | null; rank: string | null; main: boolean }[],
): Promise<OrgSearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const upper = q.toUpperCase();
  const needle = q.toLowerCase();

  const initialized = await sharedSql<{
    sid: string;
    name: string | null;
    member_count: string;
  }>(
    `select o.sid, o.name,
            (select count(*)::text from app_org_members m
             where m.org_sid = o.sid and m.left_at is null) as member_count
     from app_orgs o
     where o.sid like $1 or coalesce(o.name, '') ilike $2
     order by o.sid
     limit 30`,
    [`%${upper}%`, `%${q}%`],
  );

  const bySid = new Map<string, OrgSearchHit>();

  for (const org of viewerOrgs) {
    const sid = org.sid.toUpperCase();
    const name = org.name ?? "";
    if (
      !sid.includes(upper) &&
      !name.toLowerCase().includes(needle)
    ) {
      continue;
    }
    bySid.set(sid, {
      sid,
      name: org.name,
      rank: org.rank,
      main: org.main,
      member: true,
      configured: false,
      memberCount: null,
    });
  }

  for (const row of initialized) {
    const sid = row.sid.toUpperCase();
    const existing = bySid.get(sid);
    if (existing) {
      existing.configured = true;
      existing.memberCount = Number(row.member_count) || 0;
      if (!existing.name && row.name) existing.name = row.name;
    } else {
      bySid.set(sid, {
        sid,
        name: row.name,
        rank: null,
        main: false,
        member: false,
        configured: true,
        memberCount: Number(row.member_count) || 0,
      });
    }
  }

  // Exact SID lookup: if the query looks like a SID and we have no hits, probe app_orgs.
  if (bySid.size === 0 && SID_PATTERN.test(upper)) {
    const app = await getAppOrg(upper);
    const member = viewerOrgs.find((org) => org.sid.toUpperCase() === upper);
    if (app || member) {
      bySid.set(upper, {
        sid: upper,
        name: member?.name ?? app?.name ?? null,
        rank: member?.rank ?? null,
        main: member?.main ?? false,
        member: Boolean(member),
        configured: Boolean(app),
        memberCount: app?.memberCount ?? null,
      });
    } else {
      bySid.set(upper, {
        sid: upper,
        name: null,
        rank: null,
        main: false,
        member: false,
        configured: false,
        memberCount: null,
      });
    }
  }

  const initializedSids = await listInitializedSids();
  for (const hit of bySid.values()) {
    if (hit.configured) continue;
    if (initializedSids.has(hit.sid)) {
      hit.configured = true;
      const app = initialized.find((row) => row.sid.toUpperCase() === hit.sid);
      if (app) hit.memberCount = Number(app.member_count) || 0;
    }
  }

  return [...bySid.values()].sort((a, b) => {
    if (a.member !== b.member) return a.member ? -1 : 1;
    if (a.configured !== b.configured) return a.configured ? -1 : 1;
    return a.sid.localeCompare(b.sid);
  });
}
