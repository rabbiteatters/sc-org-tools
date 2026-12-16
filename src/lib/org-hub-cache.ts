/** Org hub (info + member roster) cache TTL and force-reload cooldown. */
export const ORG_HUB_TTL_MS = 30 * 60_000;

export const ORG_HUB_MEMBER_PAGE_SIZES = [10, 25, 50, 100] as const;
export type OrgHubMemberPageSize = (typeof ORG_HUB_MEMBER_PAGE_SIZES)[number];

export const ORG_HUB_MEMBER_PAGE_SIZE_KEY = "org-hub-members-page-size";

export function parseOrgHubMemberPageSize(raw: unknown): OrgHubMemberPageSize {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (n === 10 || n === 25 || n === 50 || n === 100) return n;
  return 25;
}
