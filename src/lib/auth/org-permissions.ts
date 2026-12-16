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
};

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
