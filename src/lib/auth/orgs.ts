import { sql } from "@/lib/db";
import { fetchAllOrgMembers, fetchOrgRankCatalog } from "@/lib/rsi/client";
import { decodeEntities, SID_PATTERN } from "@/lib/rsi/parse";
import { findRefinery } from "@/lib/refinery";
import { isAppOwner } from "./app-owner";
import {
  defaultPermissionsForRank,
  isLeaderRankName,
  isTopTwoOrgRank,
  mergeRankPermissionRows,
  rankLevelsFromMembers,
  rankNameKey,
  type OrgRankRef,
  type RankPermissionRow,
  type RankPermissions,
} from "./org-permissions";

export type AppOrg = {
  sid: string;
  name: string | null;
  initializedAt: string;
  membersSyncedAt: string | null;
  memberCount: number;
  /** Org home / hangout location (any location name). */
  homeLocation: string | null;
  /** Default refinery for refining when a lot is not at a refinery. */
  defaultRefineryLocation: string | null;
  /** Org default homepage widget layout (json). */
  homeLayout: unknown | null;
};

export type AppOrgMember = {
  rsiHandle: string;
  rank: string | null;
  main: boolean;
  leftAt: string | null;
};

/** Rank for a verified RSI handle in an initialized org roster (null if absent). */
export async function getAppOrgMemberRank(
  orgSid: string,
  rsiHandle: string | null | undefined,
): Promise<string | null> {
  const sid = orgSid.trim().toUpperCase();
  const handle = rsiHandle?.trim();
  if (!SID_PATTERN.test(sid) || !handle) return null;
  const rows = await sql<{ rank: string | null }>(
    `select rank from app_org_members
     where org_sid = $1 and lower(rsi_handle) = lower($2) and left_at is null`,
    [sid, handle],
  );
  return rows[0]?.rank?.trim() || null;
}

export async function getAppOrg(sid: string): Promise<AppOrg | null> {
  const upper = sid.trim().toUpperCase();
  if (!SID_PATTERN.test(upper)) return null;
  const rows = await sql<{
    sid: string;
    name: string | null;
    initialized_at: string;
    members_synced_at: string | null;
    member_count: string;
    home_location: string | null;
    default_refinery_location: string | null;
    home_layout: unknown | null;
  }>(
    `select o.sid, o.name, o.initialized_at, o.members_synced_at,
            o.home_location, o.default_refinery_location, o.home_layout,
            (select count(*)::text from app_org_members m
             where m.org_sid = o.sid and m.left_at is null) as member_count
     from app_orgs o where o.sid = $1`,
    [upper],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    sid: row.sid,
    name: row.name,
    initializedAt: row.initialized_at,
    membersSyncedAt: row.members_synced_at,
    memberCount: Number(row.member_count) || 0,
    homeLocation: row.home_location?.trim() || null,
    defaultRefineryLocation: row.default_refinery_location?.trim() || null,
    homeLayout: row.home_layout ?? null,
  };
}

export async function listInitializedSids(): Promise<Set<string>> {
  const rows = await sql<{ sid: string }>(`select sid from app_orgs`);
  return new Set(rows.map((row) => row.sid.toUpperCase()));
}

export async function getRankPermissions(sid: string): Promise<RankPermissionRow[]> {
  const upper = sid.trim().toUpperCase();
  const rows = await sql<{
    rank: string;
    rank_level: number | null;
    can_manage_storage: boolean;
    can_manage_crafts: boolean;
    can_manage_rep: boolean;
    can_view_members: boolean;
    can_manage_ranks: boolean;
  }>(
    `select rank, rank_level, can_manage_storage, can_manage_crafts, can_manage_rep,
            can_view_members, can_manage_ranks
     from app_org_rank_permissions
     where org_sid = $1
     order by rank_level desc nulls last, rank`,
    [upper],
  );
  return rows.map((row) => ({
    rank: row.rank,
    rankLevel:
      typeof row.rank_level === "number" && Number.isFinite(row.rank_level)
        ? Math.max(0, Math.min(5, Math.round(row.rank_level)))
        : null,
    canManageStorage: row.can_manage_storage,
    canManageCrafts: row.can_manage_crafts,
    canManageRep: row.can_manage_rep,
    canViewMembers: row.can_view_members,
    canManageRanks: row.can_manage_ranks,
  }));
}

/**
 * Live RSI rank catalog + saved permissions for the manage UI.
 * Empty ranks appear even when no public members hold them.
 */
export async function getManageRankPermissions(sid: string): Promise<{
  ranks: RankPermissionRow[];
  rankLevels: Record<string, number>;
}> {
  const upper = sid.trim().toUpperCase();
  const [saved, catalog] = await Promise.all([
    getRankPermissions(upper),
    fetchOrgRankCatalog(upper),
  ]);
  const refs: OrgRankRef[] = catalog.ok
    ? catalog.value.map((rank) => ({ name: rank.name, level: rank.level }))
    : [];
  const merged = mergeRankPermissionRows(saved, refs);
  // Persist newly discovered empty ranks so Sync isn't required to keep them.
  if (refs.length) {
    await seedRankPermissions(upper, refs);
  }
  return { ranks: merged.rows, rankLevels: merged.rankLevels };
}

async function seedRankPermissions(
  sid: string,
  ranks: OrgRankRef[],
): Promise<void> {
  const existing = await sql<{ rank: string }>(
    `select rank from app_org_rank_permissions where org_sid = $1`,
    [sid],
  );
  const existingByKey = new Map(
    existing.map((row) => [rankNameKey(row.rank), row.rank] as const),
  );

  for (const entry of ranks) {
    const rank = decodeEntities(entry.name).trim();
    if (!rank) continue;
    const level = Math.max(0, Math.min(5, Math.round(entry.level)));
    const defaults = defaultPermissionsForRank(rank);
    const key = rankNameKey(rank);
    const priorName = existingByKey.get(key);
    // Rename entity-encoded leftovers (Affili&eacute; → Affilié) before upsert.
    if (priorName && priorName !== rank) {
      await sql(
        `update app_org_rank_permissions
         set rank = $3, rank_level = $4
         where org_sid = $1 and rank = $2`,
        [sid, priorName, rank, level],
      );
      existingByKey.set(key, rank);
      continue;
    }
    await sql(
      `insert into app_org_rank_permissions (
         org_sid, rank, rank_level, can_manage_storage, can_manage_crafts, can_manage_rep,
         can_view_members, can_manage_ranks
       ) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (org_sid, rank) do update set
         rank_level = excluded.rank_level`,
      [
        sid,
        rank,
        level,
        defaults.canManageStorage,
        defaults.canManageCrafts,
        defaults.canManageRep,
        defaults.canViewMembers,
        defaults.canManageRanks,
      ],
    );
    existingByKey.set(key, rank);
  }
}

export async function permissionsForRank(
  sid: string,
  rank: string | null,
): Promise<RankPermissions | null> {
  const upper = sid.trim().toUpperCase();
  if (!rank) return defaultPermissionsForRank("Member");
  const rows = await sql<{
    can_manage_storage: boolean;
    can_manage_crafts: boolean;
    can_manage_rep: boolean;
    can_view_members: boolean;
    can_manage_ranks: boolean;
  }>(
    `select can_manage_storage, can_manage_crafts, can_manage_rep,
            can_view_members, can_manage_ranks
     from app_org_rank_permissions where org_sid = $1 and rank = $2`,
    [upper, rank],
  );
  const row = rows[0];
  if (!row) return defaultPermissionsForRank(rank);
  return {
    canManageStorage: row.can_manage_storage,
    canManageCrafts: row.can_manage_crafts,
    canManageRep: row.can_manage_rep,
    canViewMembers: row.can_view_members,
    canManageRanks: row.can_manage_ranks,
  };
}

export function canManageRanks(
  rank: string | null,
  permissions: RankPermissions | null,
): boolean {
  if (permissions?.canManageRanks) return true;
  return isLeaderRankName(rank);
}

/**
 * Who may change org-manage config (rank permissions / locations).
 * App owner always; once initialized, only the highest two ranks.
 * Before init, any org member may bootstrap (same as canInitializeOrg).
 */
export async function canEditOrgManageConfig(
  discordId: string,
  orgSid: string,
  orgRank: string | null,
  opts?: { orgMember?: boolean },
): Promise<boolean> {
  if (isAppOwner(discordId)) return true;
  const upper = orgSid.trim().toUpperCase();
  const rows = await getRankPermissions(upper);
  if (rows.length === 0) {
    return Boolean(opts?.orgMember);
  }
  return isTopTwoOrgRank(
    orgRank,
    rows.map((row) => row.rank),
  );
}

/**
 * Who may edit the org homepage default + announcements.
 * App owner always; same as manage (top two / pre-init); plus RSI star
 * levels 4–5 (`rank_level` — not filter index 4/5).
 */
export async function canEditOrgHomepage(
  discordId: string,
  orgSid: string,
  orgRank: string | null,
  opts?: { orgMember?: boolean },
): Promise<boolean> {
  if (await canEditOrgManageConfig(discordId, orgSid, orgRank, opts)) {
    return true;
  }
  if (!opts?.orgMember && !orgRank?.trim()) return false;
  const upper = orgSid.trim().toUpperCase();
  const rows = await getRankPermissions(upper);
  if (!orgRank?.trim() || rows.length === 0) return false;
  const key = rankNameKey(orgRank);
  const match = rows.find((row) => rankNameKey(row.rank) === key);
  const level = match?.rankLevel;
  return typeof level === "number" && level >= 4;
}

/**
 * First-time org setup: any public member of that org (or the app owner).
 * Re-init / sync after setup still uses canEditOrgManageConfig (top two).
 */
export async function canInitializeOrg(
  discordId: string,
  orgSid: string,
  opts?: { orgMember?: boolean },
): Promise<boolean> {
  if (isAppOwner(discordId)) return true;
  const upper = orgSid.trim().toUpperCase();
  if (!SID_PATTERN.test(upper)) return false;
  const existing = await getAppOrg(upper);
  if (existing) return false;
  return Boolean(opts?.orgMember);
}

/**
 * Scrape RSI public member list into app_orgs / app_org_members and seed
 * per-rank permission defaults.
 */
export async function initializeOrg(
  sid: string,
  name: string | null = null,
): Promise<{ ok: true; org: AppOrg; notice: string } | { ok: false; error: string }> {
  const upper = sid.trim().toUpperCase();
  if (!SID_PATTERN.test(upper)) {
    return { ok: false, error: "Enter a valid organisation SID." };
  }
  const roster = await fetchAllOrgMembers(upper, { fresh: true });
  if (!roster.ok) {
    return { ok: false, error: roster.message };
  }
  const visible = roster.value.filter((member) => !member.hidden && member.nick);
  if (visible.length === 0) {
    return {
      ok: false,
      error: `RSI returned no public members for ${upper}. Check the SID or try again later.`,
    };
  }

  await sql(
    `insert into app_orgs (sid, name, initialized_at, members_synced_at, updated_at)
     values ($1, $2, now(), now(), now())
     on conflict (sid) do update set
       name = coalesce(excluded.name, app_orgs.name),
       members_synced_at = now(),
       updated_at = now()`,
    [upper, name],
  );

  const seen = new Set(visible.map((member) => member.nick.toLowerCase()));
  for (const member of visible) {
    await sql(
      `insert into app_org_members (org_sid, rsi_handle, rank, main, last_seen_at, left_at)
       values ($1, $2, $3, $4, now(), null)
       on conflict (org_sid, rsi_handle) do update set
         rank = excluded.rank,
         main = excluded.main,
         last_seen_at = now(),
         left_at = null`,
      [upper, member.nick, member.rank, member.main],
    );
  }
  const existing = await sql<{ rsi_handle: string }>(
    `select rsi_handle from app_org_members where org_sid = $1 and left_at is null`,
    [upper],
  );
  for (const row of existing) {
    if (!seen.has(row.rsi_handle.toLowerCase())) {
      await sql(
        `update app_org_members set left_at = now() where org_sid = $1 and rsi_handle = $2`,
        [upper, row.rsi_handle],
      );
    }
  }

  const catalog = await fetchOrgRankCatalog(upper, { fresh: true });
  let rankRefs: OrgRankRef[];
  if (catalog.ok && catalog.value.length) {
    rankRefs = catalog.value.map((rank) => ({ name: rank.name, level: rank.level }));
  } else {
    const levels = rankLevelsFromMembers(visible);
    const names = [
      ...new Set(visible.map((member) => member.rank?.trim() || "Member")),
    ];
    rankRefs = names.map((name) => ({
      name,
      level: levels[name.toLowerCase()] ?? 1,
    }));
  }
  await seedRankPermissions(upper, rankRefs);

  const org = await getAppOrg(upper);
  if (!org) return { ok: false, error: "Org init failed to persist." };
  return {
    ok: true,
    org,
    notice: `Initialized ${upper}: ${visible.length} public member${visible.length === 1 ? "" : "s"}, ${rankRefs.length} rank${rankRefs.length === 1 ? "" : "s"}.`,
  };
}

/** Re-sync roster from RSI (same path as init); marks departed members. */
export async function syncOrgMembers(
  sid: string,
): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const result = await initializeOrg(sid);
  if (!result.ok) return result;
  return { ok: true, notice: result.notice.replace(/^Initialized/, "Synced") };
}

export async function saveRankPermissions(
  sid: string,
  rows: RankPermissionRow[],
): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const upper = sid.trim().toUpperCase();
  const org = await getAppOrg(upper);
  if (!org) return { ok: false, error: "Initialize the org before editing ranks." };
  if (!rows.length) return { ok: false, error: "No ranks to save." };

  let leaders = 0;
  for (const row of rows) {
    if (row.canManageRanks) leaders += 1;
  }
  if (leaders === 0) {
    return { ok: false, error: "At least one rank must keep “manage ranks”." };
  }

  for (const row of rows) {
    const rank = row.rank.trim();
    if (!rank) continue;
    const level =
      typeof row.rankLevel === "number" && Number.isFinite(row.rankLevel)
        ? Math.max(0, Math.min(5, Math.round(row.rankLevel)))
        : null;
    await sql(
      `insert into app_org_rank_permissions (
         org_sid, rank, rank_level, can_manage_storage, can_manage_crafts, can_manage_rep,
         can_view_members, can_manage_ranks
       ) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (org_sid, rank) do update set
         rank_level = coalesce(excluded.rank_level, app_org_rank_permissions.rank_level),
         can_manage_storage = excluded.can_manage_storage,
         can_manage_crafts = excluded.can_manage_crafts,
         can_manage_rep = excluded.can_manage_rep,
         can_view_members = excluded.can_view_members,
         can_manage_ranks = excluded.can_manage_ranks`,
      [
        upper,
        rank,
        level,
        row.canManageStorage,
        row.canManageCrafts,
        row.canManageRep,
        row.canViewMembers,
        row.canManageRanks,
      ],
    );
  }
  await sql(`update app_orgs set updated_at = now() where sid = $1`, [upper]);
  return { ok: true, notice: `Saved rank permissions for ${upper}.` };
}

/** Update this org’s home / default refinery only (never other orgs). */
export async function saveOrgLocations(
  sid: string,
  fields: { homeLocation?: string | null; defaultRefineryLocation?: string | null },
): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const upper = sid.trim().toUpperCase();
  const org = await getAppOrg(upper);
  if (!org) return { ok: false, error: "Initialize the org before editing locations." };

  const home =
    fields.homeLocation === undefined
      ? org.homeLocation
      : fields.homeLocation?.trim() || null;
  let refinery =
    fields.defaultRefineryLocation === undefined
      ? org.defaultRefineryLocation
      : fields.defaultRefineryLocation?.trim() || null;

  if (refinery) {
    const hit = findRefinery(refinery);
    if (!hit) {
      return { ok: false, error: `${refinery} has no refinery, so it cannot be the default.` };
    }
    refinery = hit.name;
  }

  await sql(
    `update app_orgs
     set home_location = $2,
         default_refinery_location = $3,
         updated_at = now()
     where sid = $1`,
    [upper, home, refinery],
  );
  return { ok: true, notice: `Saved locations for ${upper}.` };
}
