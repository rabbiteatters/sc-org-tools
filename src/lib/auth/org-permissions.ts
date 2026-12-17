/** Per-rank capability flags for an initialized app org. */

export type RankPermissions = {
  canManageStorage: boolean;
  canManageCrafts: boolean;
  canManageRep: boolean;
  canViewMembers: boolean;
  /** Leaders only: edit these permission rows. */
  canManageRanks: boolean;
};

export type RankPermissionRow = RankPermissions & {
  rank: string;
  /** RSI star level 0–5 when known from the org rank catalog or roster. */
  rankLevel?: number | null;
};

/** Rank title + star level from RSI (members page catalog or roster). */
export type OrgRankRef = {
  name: string;
  level: number;
};

/** Decode common HTML entities in RSI rank titles (no parse.ts import — smoke-safe). */
function decodeRankName(name: string): string {
  return name
    .replace(/&nbsp;/gi, " ")
    .replace(/&eacute;/gi, "é")
    .replace(/&Eacute;/g, "É")
    .replace(/&egrave;/gi, "è")
    .replace(/&agrave;/gi, "à")
    .replace(/&acirc;/gi, "â")
    .replace(/&ccedil;/gi, "ç")
    .replace(/&uuml;/gi, "ü")
    .replace(/&ouml;/gi, "ö")
    .replace(/&auml;/gi, "ä")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : _;
    });
}

/** Lowercased rank key with HTML entities decoded (Affili&eacute; → affilié). */
export function rankNameKey(name: string): string {
  return decodeRankName(name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Merge saved permission rows with the live RSI rank catalog so empty ranks
 * appear and stars use RSI levels. Catalog order (high → low) is preserved.
 */
export function mergeRankPermissionRows(
  saved: RankPermissionRow[],
  catalog: OrgRankRef[],
): { rows: RankPermissionRow[]; rankLevels: Record<string, number> } {
  const savedBy = new Map(
    saved.map((row) => [rankNameKey(row.rank), row] as const),
  );
  const rankLevels: Record<string, number> = {};

  for (const row of saved) {
    const key = rankNameKey(row.rank);
    if (!key) continue;
    if (typeof row.rankLevel === "number" && Number.isFinite(row.rankLevel)) {
      rankLevels[key] = Math.max(0, Math.min(5, Math.round(row.rankLevel)));
    }
  }
  for (const entry of catalog) {
    const key = rankNameKey(entry.name);
    if (!key || !Number.isFinite(entry.level)) continue;
    rankLevels[key] = Math.max(0, Math.min(5, Math.round(entry.level)));
  }

  if (catalog.length === 0) {
    const ordered = sortRanksByLevel(
      saved.map((row) => row.rank),
      rankLevels,
    );
    const byName = new Map(saved.map((row) => [rankNameKey(row.rank), row]));
    return {
      rows: ordered
        .map((name) => byName.get(rankNameKey(name)))
        .filter((row): row is RankPermissionRow => Boolean(row))
        .map((row) => {
          const key = rankNameKey(row.rank);
          return {
            ...row,
            rank: decodeRankName(row.rank).trim(),
            rankLevel: rankLevels[key] ?? row.rankLevel ?? null,
          };
        }),
      rankLevels,
    };
  }

  const rows: RankPermissionRow[] = [];
  const used = new Set<string>();
  for (const entry of catalog) {
    const key = rankNameKey(entry.name);
    if (!key || used.has(key)) continue;
    used.add(key);
    const existing = savedBy.get(key);
    const level = rankLevels[key] ?? entry.level;
    const name = decodeRankName(entry.name).trim();
    if (existing) {
      rows.push({ ...existing, rank: name, rankLevel: level });
    } else {
      rows.push({
        rank: name,
        rankLevel: level,
        ...defaultPermissionsForRank(name),
      });
    }
  }
  for (const row of saved) {
    const key = rankNameKey(row.rank);
    if (!key || used.has(key)) continue;
    used.add(key);
    rows.push({
      ...row,
      rank: decodeRankName(row.rank).trim(),
      rankLevel: rankLevels[key] ?? row.rankLevel ?? null,
    });
  }
  return { rows, rankLevels };
}

const LEADER_RANK =
  /^(director|founder|leader|boss|admiral|owner|chairman|president|commander[- ]?in[- ]?chief)\b/i;
const OFFICER_RANK =
  /^(officer|captain|commander|lieutenant|fleet|wing|council|admin|executive)\b/i;

export const DEFAULT_MEMBER_PERMISSIONS: RankPermissions = {
  canManageStorage: true,
  canManageCrafts: true,
  canManageRep: true,
  canViewMembers: true,
  canManageRanks: false,
};

export function isLeaderRankName(rank: string | null | undefined): boolean {
  return Boolean(rank && LEADER_RANK.test(rank.trim()));
}

export function isOfficerRankName(rank: string | null | undefined): boolean {
  return Boolean(rank && OFFICER_RANK.test(rank.trim()));
}

/** Lower score = higher seniority (leaders, then officers, then everyone else). */
export function rankHierarchyScore(rank: string): number {
  const name = rank.trim();
  if (LEADER_RANK.test(name)) return 0;
  if (OFFICER_RANK.test(name)) return 1;
  return 2;
}

/** Stable seniority order for an org’s rank list. */
export function sortRanksByHierarchy(ranks: string[]): string[] {
  return [...ranks].sort((a, b) => {
    const score = rankHierarchyScore(a) - rankHierarchyScore(b);
    if (score !== 0) return score;
    return a.localeCompare(b);
  });
}

/** True when `rank` is among the org’s highest two ranks. */
export function isTopTwoOrgRank(
  rank: string | null | undefined,
  allRanks: string[],
): boolean {
  if (!rank?.trim() || allRanks.length === 0) return false;
  const needle = rank.trim().toLowerCase();
  return sortRanksByHierarchy(allRanks)
    .slice(0, 2)
    .some((name) => name.trim().toLowerCase() === needle);
}

/**
 * Star count (0–5) for a rank icon row.
 * Prefer scraped RSI `rank.level` via `rankLevels` (name → level).
 * Without levels, seniority heuristics apply (name-only — unreliable for
 * custom titles like Wildcard / Vanguard / Recruit).
 */
export function rankStarCount(
  rank: string | null | undefined,
  allRanks: string[] = [],
  rankLevels: Record<string, number> = {},
): number {
  if (!rank?.trim()) return 0;
  const key = rankNameKey(rank);
  if (Object.prototype.hasOwnProperty.call(rankLevels, key)) {
    const level = rankLevels[key];
    if (typeof level === "number" && Number.isFinite(level)) {
      return Math.max(0, Math.min(5, Math.round(level)));
    }
  }
  if (allRanks.length > 0) {
    const ordered = sortRanksByHierarchy(allRanks);
    const idx = ordered.findIndex(
      (name) => name.trim().toLowerCase() === rank.trim().toLowerCase(),
    );
    if (idx >= 0) {
      const levels = Math.min(5, Math.max(1, ordered.length));
      return Math.max(1, levels - idx);
    }
  }
  if (isLeaderRankName(rank)) return 5;
  if (isOfficerRankName(rank)) return 3;
  return 1;
}

/** Build lowercased rank → RSI level map from scraped member rows. */
export function rankLevelsFromMembers(
  members: { rank?: string | null; rankLevel?: number | null }[],
): Record<string, number> {
  const levels: Record<string, number> = {};
  for (const member of members) {
    const name = member.rank?.trim();
    if (!name || member.rankLevel == null || !Number.isFinite(member.rankLevel)) {
      continue;
    }
    const key = name.toLowerCase();
    const level = Math.max(0, Math.min(5, Math.round(member.rankLevel)));
    // Keep the highest level seen for a title (roster should agree).
    if (levels[key] == null || level > levels[key]) levels[key] = level;
  }
  return levels;
}

/** Unique rank titles ordered by RSI level (low → high), then name. */
export function sortRanksByLevel(
  ranks: string[],
  rankLevels: Record<string, number> = {},
): string[] {
  return [...ranks].sort((a, b) => {
    const la = rankLevels[a.trim().toLowerCase()];
    const lb = rankLevels[b.trim().toLowerCase()];
    const aKnown = typeof la === "number";
    const bKnown = typeof lb === "number";
    if (aKnown && bKnown && la !== lb) return la - lb;
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    return a.localeCompare(b);
  });
}

/** Sensible defaults from the RSI rank title when an org is first initialized. */
export function defaultPermissionsForRank(rank: string): RankPermissions {
  const name = rank.trim() || "Member";
  if (LEADER_RANK.test(name)) {
    return {
      canManageStorage: true,
      canManageCrafts: true,
      canManageRep: true,
      canViewMembers: true,
      canManageRanks: true,
    };
  }
  if (OFFICER_RANK.test(name)) {
    return {
      canManageStorage: true,
      canManageCrafts: true,
      canManageRep: true,
      canViewMembers: true,
      canManageRanks: false,
    };
  }
  return { ...DEFAULT_MEMBER_PERMISSIONS };
}

export function permissionsEqual(a: RankPermissions, b: RankPermissions): boolean {
  return (
    a.canManageStorage === b.canManageStorage &&
    a.canManageCrafts === b.canManageCrafts &&
    a.canManageRep === b.canManageRep &&
    a.canViewMembers === b.canViewMembers &&
    a.canManageRanks === b.canManageRanks
  );
}
