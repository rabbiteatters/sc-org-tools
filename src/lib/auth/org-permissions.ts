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
