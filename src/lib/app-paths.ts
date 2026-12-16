/** App routes: landing at `/`, tools at top-level paths. */
export const paths = {
  landing: "/",
  home: "/home",
  mine: "/mine",
  mining: "/mine",
  storage: "/storage",
  craft: "/craft",
  catalog: "/catalog",
  rep: "/rep",
  org: "/org",
  profile: "/profile",
  /** @deprecated Use paths.profile — kept for call-site migration. */
  account: "/profile",
  /** @deprecated Use paths.mine — kept for call-site migration. */
  preview: "/mine",
  discordLogin: (next = "/") =>
    `/api/auth/discord/login?next=${encodeURIComponent(next)}`,
} as const;

export const TOOL_NAV = [
  { key: "home", href: paths.home, label: "Home" },
  { key: "mining", href: paths.mine, label: "Mining" },
  { key: "storage", href: paths.storage, label: "Storage" },
  { key: "craft", href: paths.craft, label: "Crafting" },
  { key: "catalog", href: paths.catalog, label: "Catalog" },
  { key: "rep", href: paths.rep, label: "Reputation" },
  { key: "org", href: paths.org, label: "Org" },
] as const;

export type ToolNavKey = (typeof TOOL_NAV)[number]["key"] | "profile" | "account";

/** Old URLs → new paths (live server redirects + static preview client redirects). */
export const LEGACY_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: "/preview", destination: paths.mine },
  { source: "/preview/storage", destination: paths.storage },
  { source: "/preview/craft", destination: paths.craft },
  { source: "/preview/catalog", destination: paths.catalog },
  { source: "/preview/rep", destination: paths.rep },
  { source: "/account", destination: paths.profile },
];
