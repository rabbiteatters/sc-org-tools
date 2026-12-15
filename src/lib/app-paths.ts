/** Tool suite lives under `/preview`; landing and account stay at the site root. */
export const PREVIEW_ROOT = "/preview";

export const paths = {
  landing: "/",
  preview: PREVIEW_ROOT,
  mining: PREVIEW_ROOT,
  storage: `${PREVIEW_ROOT}/storage`,
  craft: `${PREVIEW_ROOT}/craft`,
  catalog: `${PREVIEW_ROOT}/catalog`,
  rep: `${PREVIEW_ROOT}/rep`,
  account: "/account",
  discordLogin: (next = PREVIEW_ROOT) =>
    `/api/auth/discord/login?next=${encodeURIComponent(next)}`,
} as const;

export const TOOL_NAV = [
  { key: "mining", href: paths.mining, label: "Mining" },
  { key: "storage", href: paths.storage, label: "Storage" },
  { key: "craft", href: paths.craft, label: "Crafting" },
  { key: "catalog", href: paths.catalog, label: "Catalog" },
  { key: "rep", href: paths.rep, label: "Reputation" },
] as const;

export type ToolNavKey = (typeof TOOL_NAV)[number]["key"] | "account";
