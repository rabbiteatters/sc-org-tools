/** Reserved first segments — not organisation SIDs. */
export const RESERVED_PATH_SEGMENTS = new Set([
  "",
  "api",
  "beta",
  "home",
  "mine",
  "storage",
  "craft",
  "catalog",
  "rep",
  "org",
  "profile",
  "settings",
  "account",
  "invite",
  "preview",
  "_next",
  "favicon.ico",
]);

export type ToolKey =
  | "home"
  | "mining"
  | "storage"
  | "craft"
  | "catalog"
  | "rep"
  | "org";

const TOOL_SEGMENTS: Record<ToolKey, string> = {
  home: "home",
  mining: "mine",
  storage: "storage",
  craft: "craft",
  catalog: "catalog",
  rep: "rep",
  org: "org",
};

/** Normalize and validate an org SID for URL use. */
export function normalizeOrgSid(raw: string | null | undefined): string | null {
  const sid = raw?.trim().toUpperCase() || null;
  if (!sid) return null;
  if (RESERVED_PATH_SEGMENTS.has(sid.toLowerCase())) return null;
  if (!/^[A-Z0-9_-]{2,20}$/.test(sid)) return null;
  return sid;
}

/** Personal tool path (no org prefix). */
export function personalPath(tool: ToolKey): string {
  return `/${TOOL_SEGMENTS[tool]}`;
}

/**
 * Org-scoped tool path: `/{ORG}/mine`, etc.
 * `org` tool → `/{ORG}` hub (search stays at `/org` when personal).
 */
export function orgPath(orgSid: string, tool: ToolKey): string {
  const sid = normalizeOrgSid(orgSid);
  if (!sid) return personalPath(tool);
  if (tool === "org") return `/${sid}`;
  return `/${sid}/${TOOL_SEGMENTS[tool]}`;
}

/** Per-org management page (rank permissions + locations for that SID only). */
export function orgManagePath(orgSid: string): string {
  const sid = normalizeOrgSid(orgSid);
  return sid ? `/${sid}/manage` : personalPath("org");
}

/** Paths for the current view mode. */
export function toolPaths(orgSid?: string | null) {
  const sid = normalizeOrgSid(orgSid ?? null);
  const path = (tool: ToolKey) => (sid ? orgPath(sid, tool) : personalPath(tool));
  return {
    landing: "/",
    home: path("home"),
    mine: path("mining"),
    mining: path("mining"),
    storage: path("storage"),
    craft: path("craft"),
    catalog: path("catalog"),
    rep: path("rep"),
    /**
     * Org tool path: `/{ORG}` hub when org-scoped (used by view switching).
     * Site nav “Org” always uses `personalPath("org")` → `/org` search.
     */
    org: sid ? `/${sid}` : "/org",
    profile: "/profile",
    settings: "/settings",
    account: "/profile",
    /** Redeem a beta invite code: `/invite/<code>`. */
    invite: (code: string) =>
      `/invite/${encodeURIComponent(code.trim().toUpperCase().replace(/\s+/g, ""))}`,
    preview: path("mining"),
    orgSid: sid,
    discordLogin: (next = "/") =>
      `/api/auth/discord/login?next=${encodeURIComponent(next)}`,
  } as const;
}

/** Default personal paths (no org). */
export const paths = toolPaths(null);

export function toolNav(orgSid?: string | null) {
  const p = toolPaths(orgSid);
  return [
    { key: "home" as const, href: p.home, label: "Home" },
    { key: "mining" as const, href: p.mine, label: "Mining" },
    { key: "storage" as const, href: p.storage, label: "Storage" },
    { key: "craft" as const, href: p.craft, label: "Crafting" },
    { key: "catalog" as const, href: p.catalog, label: "Catalog" },
    { key: "rep" as const, href: p.rep, label: "Reputation" },
    // Always the org search home — never the current org hub.
    { key: "org" as const, href: personalPath("org"), label: "Org" },
  ];
}

export const TOOL_NAV = toolNav(null);

export type ToolNavKey =
  | (typeof TOOL_NAV)[number]["key"]
  | "profile"
  | "settings"
  | "account";

/**
 * Read org SID from a pathname like `/TESTORG/mine` or hub `/TESTORG`.
 * Returns null for personal routes and reserved segments.
 */
export function orgSidFromPathname(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const first = parts[0];
  if (RESERVED_PATH_SEGMENTS.has(first.toLowerCase())) return null;
  if (parts.length === 1) return normalizeOrgSid(first);
  return normalizeOrgSid(first);
}

/** Which tool a pathname refers to (personal or org-prefixed). */
export function toolKeyFromPathname(pathname: string | null | undefined): ToolKey | null {
  if (!pathname) return null;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const segment =
    parts.length >= 2 && !RESERVED_PATH_SEGMENTS.has(parts[0].toLowerCase())
      ? parts[1]
      : parts[0];
  const hit = (Object.entries(TOOL_SEGMENTS) as [ToolKey, string][]).find(
    ([, value]) => value === segment,
  );
  return hit?.[0] ?? null;
}

/** Swap personal ↔ org prefix while keeping the same tool when possible. */
export function switchViewPath(
  pathname: string | null | undefined,
  nextOrgSid: string | null,
): string {
  const parts = (pathname ?? "").split("/").filter(Boolean);
  // Bare `/{ORG}` hub (single non-reserved segment).
  const onOrgHub =
    parts.length === 1 && !RESERVED_PATH_SEGMENTS.has(parts[0].toLowerCase());
  const tool = onOrgHub ? ("org" as const) : (toolKeyFromPathname(pathname) ?? "home");
  if (nextOrgSid) return orgPath(nextOrgSid, tool);
  // Leaving org hub → personal org search page.
  if (tool === "org") return personalPath("org");
  return personalPath(tool);
}

/**
 * Org SID from a bare hub path `/{ORG}` (no tool segment).
 * Distinct from orgSidFromPathname, which needs `/{ORG}/tool`.
 */
export function orgSidFromHubPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 1) return null;
  if (RESERVED_PATH_SEGMENTS.has(parts[0].toLowerCase())) return null;
  return normalizeOrgSid(parts[0]);
}

/** Old URLs → new paths (live server redirects + static preview client redirects). */
export const LEGACY_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: "/preview", destination: paths.mine },
  { source: "/preview/storage", destination: paths.storage },
  { source: "/preview/craft", destination: paths.craft },
  { source: "/preview/catalog", destination: paths.catalog },
  { source: "/preview/rep", destination: paths.rep },
  { source: "/account", destination: paths.profile },
];
