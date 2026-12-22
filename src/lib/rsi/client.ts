import { ORG_HUB_TTL_MS } from "@/lib/org-hub-cache";
import { takeToken } from "@/lib/rate-limit";
import {
  HANDLE_PATTERN,
  SID_PATTERN,
  looksBlocked,
  parseOrgMembers,
  parseOrgPage,
  parseOrgRankCatalog,
  parseOrganizations,
  parseProfile,
  type RsiMainOrg,
  type RsiOrgMember,
  type RsiOrgMembership,
  type RsiOrgPage,
  type RsiOrgRank,
  type RsiProfile,
} from "./parse";

export type { RsiOrgRank } from "./parse";

export { ORG_HUB_TTL_MS } from "@/lib/org-hub-cache";

const TIMEOUT_MS = 10_000;
const PROFILE_TTL_MS = 5 * 60_000;
const MEMBER_TTL_MS = 5 * 60_000;
const NEGATIVE_TTL_MS = 60_000;
const GLOBAL_LIMIT = { max: 40, windowMs: 60_000 };

export type RsiFailure =
  | "not_found"
  | "blocked"
  | "unavailable"
  | "rate_limited";

export type RsiResult<T> =
  | { ok: true; value: T }
  | { ok: false; failure: RsiFailure; message: string; retryAfterSeconds?: number };

export const RSI_FAILURE_MESSAGES: Record<RsiFailure, string> = {
  not_found: "RSI has no citizen with that handle.",
  blocked:
    "RSI refused the request (it may be rate limiting or challenging this server). Try again in a few minutes.",
  unavailable: "Could not reach RSI. Try again in a few minutes.",
  rate_limited: "Too many RSI lookups right now. Try again shortly.",
};

function fail<T>(failure: RsiFailure, retryAfterSeconds?: number): RsiResult<T> {
  return {
    ok: false,
    failure,
    message: RSI_FAILURE_MESSAGES[failure],
    retryAfterSeconds,
  };
}

function baseUrl(): string {
  return (process.env.RSI_BASE_URL?.trim() || "https://robertsspaceindustries.com").replace(
    /\/+$/,
    "",
  );
}

type Cached<T> = { value: RsiResult<T>; expires: number };

/** Next can load this module once per route bundle. Keep caches on globalThis so a recheck is visible everywhere. */
function sharedCache<T>(name: string): Map<string, T> {
  const root = globalThis as typeof globalThis & {
    __rsiCaches?: Record<string, Map<string, unknown>>;
  };
  root.__rsiCaches ??= {};
  root.__rsiCaches[name] ??= new Map();
  return root.__rsiCaches[name] as Map<string, T>;
}

const profileCache = sharedCache<Cached<RsiProfile>>("profile");
const memberCache = sharedCache<Cached<MemberLookup>>("member");
const organizationsCache = sharedCache<Cached<RsiOrgMembership[]>>("organizations");
const orgPageCache = sharedCache<Cached<RsiOrgPage>>("orgPage");
const orgRosterPreviewCache = sharedCache<
  Cached<{ members: RsiOrgMember[]; totalRows: number | null }>
>("orgRosterPreview");

function remember<T>(
  cache: Map<string, Cached<T>>,
  key: string,
  value: RsiResult<T>,
): void {
  if (!value.ok && value.failure !== "not_found") return;
  cache.set(key, {
    value,
    expires: Date.now() + (value.ok ? PROFILE_TTL_MS : NEGATIVE_TTL_MS),
  });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
}

type RawResponse =
  | { ok: true; status: number; text: string }
  | { ok: false; failure: RsiFailure; retryAfterSeconds?: number };

async function rsiRequest(path: string, init?: RequestInit): Promise<RawResponse> {
  const limit = takeToken("rsi:global", GLOBAL_LIMIT.max, GLOBAL_LIMIT.windowMs);
  if (!limit.ok) {
    return {
      ok: false,
      failure: "rate_limited",
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      ...init,
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        // Browser-like UA: RSI often 404s bare bot strings on citizen pages.
        "user-agent":
          "Mozilla/5.0 (compatible; sc-org-tools/1.0; +https://github.com/rabbiteatters/sc-org-tools)",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en",
        ...init?.headers,
      },
    });
    const text = await response.text();
    if (response.status === 404) return { ok: false, failure: "not_found" };
    if ([401, 403, 429].includes(response.status) || looksBlocked(text)) {
      return { ok: false, failure: "blocked" };
    }
    if (!response.ok) return { ok: false, failure: "unavailable" };
    return { ok: true, status: response.status, text };
  } catch {
    return { ok: false, failure: "unavailable" };
  }
}

export function isValidHandle(handle: string): boolean {
  return HANDLE_PATTERN.test(handle);
}

/**
 * Public citizen profile. Pass `fresh` to skip the cache (ownership proof must
 * see the bio as it is now).
 */
export async function fetchProfile(
  handle: string,
  options: { fresh?: boolean } = {},
): Promise<RsiResult<RsiProfile>> {
  if (!isValidHandle(handle)) return fail("not_found");
  const key = handle.toLowerCase();
  const hit = profileCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;
  const response = await rsiRequest(`/citizens/${encodeURIComponent(handle)}`);
  if (!response.ok) {
    const result = fail<RsiProfile>(response.failure);
    remember(profileCache, key, result);
    return result;
  }
  const profile = parseProfile(response.text);
  if (!profile.handle) {
    // A 200 page without a handle block is not a citizen profile.
    const result = fail<RsiProfile>("not_found");
    remember(profileCache, key, result);
    return result;
  }
  const result: RsiResult<RsiProfile> = { ok: true, value: profile };
  remember(profileCache, key, result);
  return result;
}

type MemberLookup = { found: boolean; rank: string | null };

type OrgMembersPage = {
  members: ReturnType<typeof parseOrgMembers>;
  totalRows: number | null;
};

type OrgMembersQuery = {
  search?: string;
  page?: number;
  pagesize?: number;
  /** RSI rank filter index (1 = highest). */
  rank?: number;
  /** `1` = main org, `0` = affiliate. */
  main_org?: 0 | 1;
};

async function fetchOrgMembersPage(
  sid: string,
  options: OrgMembersQuery = {},
): Promise<RsiResult<OrgMembersPage>> {
  const page = options.page ?? 1;
  const pagesize = options.pagesize ?? 32;
  const payload: Record<string, string | number> = {
    symbol: sid,
    search: options.search ?? "",
    pagesize,
    page,
  };
  if (typeof options.rank === "number") payload.rank = options.rank;
  if (options.main_org === 0 || options.main_org === 1) {
    payload.main_org = options.main_org;
  }
  const response = await rsiRequest("/api/orgs/getOrgMembers", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    return fail(response.failure, response.retryAfterSeconds);
  }
  let body: {
    success?: number;
    data?: { html?: string; totalrows?: number } | null;
  };
  try {
    body = JSON.parse(response.text);
  } catch {
    return fail("unavailable");
  }
  if (body.success !== 1 || !body.data || typeof body.data.html !== "string") {
    return fail("unavailable");
  }
  return {
    ok: true,
    value: {
      members: parseOrgMembers(body.data.html),
      totalRows:
        typeof body.data.totalrows === "number" && Number.isFinite(body.data.totalrows)
          ? body.data.totalrows
          : null,
    },
  };
}

/**
 * Looks the handle up in the organisation's public member list. Members who
 * redacted their membership are listed as blank rows, so they never match.
 */
async function fetchOrgMember(
  sid: string,
  handle: string,
  fresh: boolean,
): Promise<RsiResult<MemberLookup>> {
  const key = `${sid.toLowerCase()}:${handle.toLowerCase()}`;
  const hit = memberCache.get(key);
  if (!fresh && hit && hit.expires > Date.now()) return hit.value;
  const page = await fetchOrgMembersPage(sid, { search: handle, page: 1, pagesize: 32 });
  if (!page.ok) return fail(page.failure);
  const match = page.value.members.find(
    (member) => !member.hidden && member.nick.toLowerCase() === handle.toLowerCase(),
  );
  const result: RsiResult<MemberLookup> = {
    ok: true,
    value: { found: Boolean(match), rank: match?.rank ?? null },
  };
  memberCache.set(key, { value: result, expires: Date.now() + MEMBER_TTL_MS });
  if (memberCache.size > 500) memberCache.delete(memberCache.keys().next().value as string);
  return result;
}

const ALL_MEMBERS_TTL_MS = MEMBER_TTL_MS;
const allMembersCache = sharedCache<Cached<ReturnType<typeof parseOrgMembers>>>("allMembers");

/**
 * Public organisation profile page (`/orgs/{SID}`): name, count, intro, tabs.
 */
export async function fetchOrgPage(
  sid: string,
  options: { fresh?: boolean } = {},
): Promise<RsiResult<RsiOrgPage>> {
  if (!SID_PATTERN.test(sid)) return fail("not_found");
  const key = sid.toUpperCase();
  const hit = orgPageCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;
  const response = await rsiRequest(`/orgs/${encodeURIComponent(key)}`);
  if (!response.ok) {
    const result = fail<RsiOrgPage>(response.failure);
    remember(orgPageCache, key, result);
    return result;
  }
  const page = parseOrgPage(response.text);
  if (!page.sid && !page.name) {
    const result = fail<RsiOrgPage>("not_found");
    remember(orgPageCache, key, result);
    return result;
  }
  if (!page.sid) page.sid = key;
  const result: RsiResult<RsiOrgPage> = { ok: true, value: page };
  remember(orgPageCache, key, result);
  return result;
}

const rankCatalogCache = sharedCache<Cached<RsiOrgRank[]>>("rankCatalog");

/**
 * Public rank catalog from `/orgs/{SID}/members` (includes empty ranks).
 * Star levels come from RSI filter indices (1 = five stars … 6 = zero).
 */
export async function fetchOrgRankCatalog(
  sid: string,
  options: { fresh?: boolean } = {},
): Promise<RsiResult<RsiOrgRank[]>> {
  if (!SID_PATTERN.test(sid)) return fail("not_found");
  const key = sid.toUpperCase();
  const hit = rankCatalogCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;

  const response = await rsiRequest(`/orgs/${encodeURIComponent(key)}/members`);
  if (!response.ok) {
    const result = fail<RsiOrgRank[]>(response.failure);
    remember(rankCatalogCache, key, result);
    return result;
  }
  const ranks = parseOrgRankCatalog(response.text);
  if (ranks.length === 0) {
    // Page loaded but filter markup missing — treat as unavailable so callers
    // can fall back to member-derived ranks instead of wiping the catalog.
    const result = fail<RsiOrgRank[]>("unavailable");
    remember(rankCatalogCache, key, result);
    return result;
  }
  const result: RsiResult<RsiOrgRank[]> = { ok: true, value: ranks };
  remember(rankCatalogCache, key, result);
  return result;
}

/**
 * Best-effort RSI org logos for a set of SIDs (uses the org-page cache).
 * Missing / failed lookups are omitted — callers should fall back to initials.
 */
export async function fetchOrgLogoMap(
  sids: string[],
): Promise<Record<string, string>> {
  const unique = [
    ...new Set(
      sids
        .map((sid) => sid.trim().toUpperCase())
        .filter((sid) => SID_PATTERN.test(sid)),
    ),
  ];
  if (!unique.length) return {};

  const logos: Record<string, string> = {};
  await Promise.all(
    unique.map(async (sid) => {
      const page = await fetchOrgPage(sid);
      if (page.ok && page.value.logoUrl) logos[sid] = page.value.logoUrl;
    }),
  );
  return logos;
}

/**
 * First page of the public member roster (for hub previews — not the full scrape).
 */
export async function fetchOrgMembersPreview(
  sid: string,
  options: { fresh?: boolean; pagesize?: number } = {},
): Promise<RsiResult<{ members: RsiOrgMember[]; totalRows: number | null }>> {
  if (!SID_PATTERN.test(sid)) return fail("not_found");
  const key = sid.toUpperCase();
  const hit = orgRosterPreviewCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;
  const page = await fetchOrgMembersPage(sid, {
    search: "",
    page: 1,
    pagesize: options.pagesize ?? 32,
  });
  if (!page.ok) return fail(page.failure);
  const result: RsiResult<{ members: RsiOrgMember[]; totalRows: number | null }> = {
    ok: true,
    value: page.value,
  };
  orgRosterPreviewCache.set(key, {
    value: result,
    expires: Date.now() + MEMBER_TTL_MS,
  });
  if (orgRosterPreviewCache.size > 100) {
    orgRosterPreviewCache.delete(orgRosterPreviewCache.keys().next().value as string);
  }
  return result;
}

/** RSI getOrgMembers is fixed at 32 rows per page (pagesize>32 is ignored). */
const ORG_MEMBERS_PAGE_SIZE = 32;
/**
 * RSI hard-caps unfiltered (and many filtered) lists at page 400.
 * Page 401+ returns success with empty html / totalrows 0 — max 12 800 rows
 * per query. Larger orgs need main/affiliate × rank (± search) sharding.
 */
const ORG_MEMBERS_MAX_PAGE = 400;
const ORG_MEMBERS_PAGE_CAP = ORG_MEMBERS_PAGE_SIZE * ORG_MEMBERS_MAX_PAGE;
/** Pause between roster pages so the global RSI limiter (40/min) can breathe. */
const ORG_MEMBERS_PAGE_GAP_MS = 50;
/** Search characters used to split oversized rank buckets (skip `0` — RSI treats it like empty). */
const ORG_MEMBERS_SEARCH_SHARDS = "abcdefghijklmnopqrstuvwxyz123456789-_";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOrgMembersPageWithRetry(
  sid: string,
  options: OrgMembersQuery,
  attempts = 4,
): Promise<RsiResult<OrgMembersPage>> {
  let last: RsiResult<OrgMembersPage> | null = null;
  for (let i = 0; i < attempts; i++) {
    const result = await fetchOrgMembersPage(sid, options);
    last = result;
    if (result.ok) return result;
    if (result.failure !== "rate_limited") return result;
    const waitMs = Math.max(1_000, (result.retryAfterSeconds ?? 2) * 1_000);
    await sleep(waitMs);
  }
  return last ?? fail("rate_limited");
}

/**
 * Page one RSI query until short/empty page, totalrows, or the page-400 cap.
 * Does not silently treat a capped truncated result as complete.
 */
async function scrapeOrgMembersQuery(
  sid: string,
  query: Omit<OrgMembersQuery, "page" | "pagesize"> = {},
): Promise<
  RsiResult<{ members: RsiOrgMember[]; totalRows: number | null; capped: boolean }>
> {
  const all: RsiOrgMember[] = [];
  let totalRows: number | null = null;
  let capped = false;
  for (let page = 1; page <= ORG_MEMBERS_MAX_PAGE; page++) {
    if (page > 1) await sleep(ORG_MEMBERS_PAGE_GAP_MS);
    const result = await fetchOrgMembersPageWithRetry(sid, {
      ...query,
      page,
      pagesize: ORG_MEMBERS_PAGE_SIZE,
    });
    if (!result.ok) {
      if (page === 1) return fail(result.failure);
      // Mid-scrape failure: return what we have and mark incomplete via capped.
      capped = true;
      break;
    }
    if (totalRows == null) totalRows = result.value.totalRows;
    if (result.value.members.length === 0) break;
    all.push(...result.value.members);
    if (result.value.members.length < ORG_MEMBERS_PAGE_SIZE) break;
    if (totalRows !== null && all.length >= totalRows) break;
    if (page === ORG_MEMBERS_MAX_PAGE) {
      // Hit RSI's hard page ceiling with more rows expected.
      if (totalRows === null || all.length < totalRows) capped = true;
    }
  }
  return { ok: true, value: { members: all, totalRows, capped } };
}

function mergeMembers(into: Map<string, RsiOrgMember>, batch: RsiOrgMember[]): void {
  for (const member of batch) {
    const nick = member.nick.trim().toLowerCase();
    if (nick) {
      if (!into.has(`nick:${nick}`)) into.set(`nick:${nick}`, member);
      continue;
    }
    // Preserve redacted slots (no stable id) — append uniquely.
    into.set(`hidden:${into.size}:${member.visibility}`, member);
  }
}

/**
 * When a single query exceeds the page-400 cap, shard by membership × rank,
 * then by search character for any bucket that is still too large.
 */
async function scrapeOrgMembersSharded(
  sid: string,
  expectedTotal: number | null,
): Promise<RsiResult<{ members: RsiOrgMember[]; totalRows: number | null }>> {
  const catalog = await fetchOrgRankCatalog(sid, { fresh: false });
  const rankIndexes = catalog.ok
    ? catalog.value.map((rank) => rank.index)
    : [1, 2, 3, 4, 5, 6];
  const merged = new Map<string, RsiOrgMember>();

  for (const main_org of [1, 0] as const) {
    for (const rank of rankIndexes) {
      const probe = await fetchOrgMembersPageWithRetry(sid, {
        main_org,
        rank,
        page: 1,
        pagesize: ORG_MEMBERS_PAGE_SIZE,
      });
      if (!probe.ok) continue;
      const bucketTotal = probe.value.totalRows ?? 0;
      if (bucketTotal === 0 && probe.value.members.length === 0) continue;

      if (bucketTotal <= ORG_MEMBERS_PAGE_CAP) {
        const scraped = await scrapeOrgMembersQuery(sid, { main_org, rank });
        if (scraped.ok) mergeMembers(merged, scraped.value.members);
        continue;
      }

      // Oversized bucket (e.g. Main Cadets on huge orgs): letter/search shards.
      for (const ch of ORG_MEMBERS_SEARCH_SHARDS) {
        const shardProbe = await fetchOrgMembersPageWithRetry(sid, {
          main_org,
          rank,
          search: ch,
          page: 1,
          pagesize: ORG_MEMBERS_PAGE_SIZE,
        });
        if (!shardProbe.ok) continue;
        const shardTotal = shardProbe.value.totalRows ?? 0;
        // Skip useless shards that RSI treats like an empty search.
        if (shardTotal >= bucketTotal) continue;
        if (shardTotal === 0 && shardProbe.value.members.length === 0) continue;
        const scraped = await scrapeOrgMembersQuery(sid, {
          main_org,
          rank,
          search: ch,
        });
        if (scraped.ok) mergeMembers(merged, scraped.value.members);
      }
    }
  }

  return {
    ok: true,
    value: {
      members: [...merged.values()],
      totalRows: expectedTotal,
    },
  };
}

async function scrapeAllOrgMemberPages(
  sid: string,
): Promise<RsiResult<{ members: RsiOrgMember[]; totalRows: number | null }>> {
  const first = await scrapeOrgMembersQuery(sid, { search: "" });
  if (!first.ok) return first;

  const { members, totalRows, capped } = first.value;
  const needsShard =
    capped ||
    (totalRows !== null && members.length < totalRows && members.length >= ORG_MEMBERS_PAGE_CAP);

  if (!needsShard) {
    return { ok: true, value: { members, totalRows } };
  }

  const sharded = await scrapeOrgMembersSharded(sid, totalRows);
  if (!sharded.ok) {
    // Fall back to whatever the capped unfiltered scrape got.
    return { ok: true, value: { members, totalRows } };
  }
  // Prefer the larger of the two sets (sharded should win).
  if (sharded.value.members.length >= members.length) return sharded;
  return { ok: true, value: { members, totalRows } };
}

/**
 * Full public member roster for an org (paginated RSI getOrgMembers).
 * Used when initializing an org in the app.
 */
export async function fetchAllOrgMembers(
  sid: string,
  options: { fresh?: boolean } = {},
): Promise<RsiResult<ReturnType<typeof parseOrgMembers>>> {
  if (!SID_PATTERN.test(sid)) return fail("not_found");
  const key = sid.toUpperCase();
  const hit = allMembersCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;

  const scraped = await scrapeAllOrgMemberPages(key);
  if (!scraped.ok) return scraped;

  const value: RsiResult<ReturnType<typeof parseOrgMembers>> = {
    ok: true,
    value: scraped.value.members,
  };
  allMembersCache.set(key, { value, expires: Date.now() + ALL_MEMBERS_TTL_MS });
  if (allMembersCache.size > 100) {
    allMembersCache.delete(allMembersCache.keys().next().value as string);
  }
  return value;
}

export type OrgCheck =
  | { status: "member"; rank: string | null; source: "profile" | "members" }
  | { status: "not_member"; mainOrgSid: string | null }
  | { status: "hidden" }
  | { status: "not_configured" }
  | { status: "not_found" }
  | { status: "blocked" | "unavailable" | "rate_limited"; message: string };

export function configuredOrgSid(): string | null {
  return configuredOrgSids()[0] ?? null;
}

/** Orgs this deployment is set up for (`ORG_SIDS` comma-list, or single `ORG_SID`). */
export function configuredOrgSids(): string[] {
  const fromList = (process.env.ORG_SIDS ?? "")
    .split(/[,\s]+/)
    .map((sid) => sid.trim().toUpperCase())
    .filter((sid) => SID_PATTERN.test(sid));
  if (fromList.length) return [...new Set(fromList)];
  const single = process.env.ORG_SID?.trim().toUpperCase() ?? "";
  return SID_PATTERN.test(single) ? [single] : [];
}

/**
 * Public citizen organizations page (main + affiliations).
 */
export async function fetchCitizenOrganizations(
  handle: string,
  options: { fresh?: boolean } = {},
): Promise<RsiResult<RsiOrgMembership[]>> {
  if (!isValidHandle(handle)) return fail("not_found");
  const key = handle.toLowerCase();
  const hit = organizationsCache.get(key);
  if (!options.fresh && hit && hit.expires > Date.now()) return hit.value;
  const response = await rsiRequest(
    `/citizens/${encodeURIComponent(handle)}/organizations`,
  );
  if (!response.ok) {
    const result = fail<RsiOrgMembership[]>(response.failure);
    remember(organizationsCache, key, result);
    return result;
  }
  const orgs = parseOrganizations(response.text).filter(
    (org) => org.sid || org.hidden,
  );
  const result: RsiResult<RsiOrgMembership[]> = { ok: true, value: orgs };
  remember(organizationsCache, key, result);
  return result;
}

function fromFailure(result: Extract<RsiResult<unknown>, { ok: false }>): OrgCheck {
  if (result.failure === "not_found") return { status: "not_found" };
  return { status: result.failure, message: result.message };
}

/**
 * Decides org membership for a handle whose profile is already fetched.
 *
 * 1. Main org on the profile: matches the SID -> member (rank included).
 * 2. Otherwise the org's public member list (covers affiliates).
 * 3. Not found anywhere: if the main org is redacted we cannot tell, so say
 *    "hidden" rather than "not a member".
 */
export async function evaluateOrg(
  handle: string,
  profile: RsiProfile,
  options: { sid?: string | null; fresh?: boolean } = {},
): Promise<OrgCheck> {
  const sid = options.sid === undefined ? configuredOrgSid() : options.sid;
  if (!sid) return { status: "not_configured" };
  const main: RsiMainOrg | null = profile.mainOrg;
  if (main && !main.hidden && main.sid?.toUpperCase() === sid.toUpperCase()) {
    return { status: "member", rank: main.rank, source: "profile" };
  }
  const listed = await fetchOrgMember(sid, handle, Boolean(options.fresh));
  if (!listed.ok) return fromFailure(listed);
  if (listed.value.found) {
    return { status: "member", rank: listed.value.rank, source: "members" };
  }
  if (main?.hidden) return { status: "hidden" };
  return { status: "not_member", mainOrgSid: main?.sid ?? null };
}

export async function checkOrgMembership(
  handle: string,
  options: { fresh?: boolean } = {},
): Promise<OrgCheck> {
  const profile = await fetchProfile(handle, options);
  if (!profile.ok) return fromFailure(profile);
  return evaluateOrg(profile.value.handle ?? handle, profile.value, options);
}

/** The bio must contain the code; spacing and case are ignored. */
export function bioHasCode(bio: string | null, code: string): boolean {
  if (!bio) return false;
  const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();
  return squash(bio).includes(squash(code));
}

/** Cadence for successful RSI profile / org-list cache entries. */
export const RSI_SUCCESS_TTL_MS = PROFILE_TTL_MS;

type OrgHubBundle = {
  page: RsiOrgPage | null;
  pageError: string | null;
  members: RsiOrgMember[];
  totalRows: number | null;
  rosterError: string | null;
};

type OrgHubCacheEntry = {
  bundle: OrgHubBundle;
  fetchedAt: number;
  expires: number;
};

/** Bump when hub roster scrape semantics change so stale partial caches are dropped. */
const ORG_HUB_CACHE_VERSION = 3;
const orgHubCache = sharedCache<OrgHubCacheEntry>("orgHub");

function orgHubCacheKey(sid: string): string {
  return `${sid.toUpperCase()}:v${ORG_HUB_CACHE_VERSION}`;
}

export type OrgHubFetchResult = OrgHubBundle & {
  fetchedAt: number | null;
  fromCache: boolean;
  canForceReload: boolean;
  reloadAvailableAt: number | null;
  /** True when `fresh` was requested before the 30‑minute cooldown elapsed. */
  reloadBlocked: boolean;
};

async function scrapeOrgRoster(
  sid: string,
): Promise<RsiResult<{ members: RsiOrgMember[]; totalRows: number | null }>> {
  // Same pagination as org init: RSI ignores pagesize>32; walk page=1..N.
  return scrapeAllOrgMemberPages(sid);
}

async function loadOrgHubBundle(sid: string): Promise<OrgHubBundle> {
  const [pageResult, rosterResult] = await Promise.all([
    fetchOrgPage(sid, { fresh: true }),
    scrapeOrgRoster(sid),
  ]);
  return {
    page: pageResult.ok ? pageResult.value : null,
    pageError: pageResult.ok ? null : pageResult.message,
    members: rosterResult.ok ? rosterResult.value.members : [],
    totalRows: rosterResult.ok
      ? (rosterResult.value.totalRows ?? rosterResult.value.members.length)
      : null,
    rosterError: rosterResult.ok ? null : rosterResult.message,
  };
}

function hubMeta(
  entry: OrgHubCacheEntry | null,
  options: { fromCache: boolean; reloadBlocked?: boolean },
): OrgHubFetchResult {
  const now = Date.now();
  if (!entry) {
    return {
      page: null,
      pageError: null,
      members: [],
      totalRows: null,
      rosterError: null,
      fetchedAt: null,
      fromCache: false,
      canForceReload: true,
      reloadAvailableAt: null,
      reloadBlocked: false,
    };
  }
  const reloadAvailableAt = entry.fetchedAt + ORG_HUB_TTL_MS;
  const canForceReload = now >= reloadAvailableAt;
  return {
    ...entry.bundle,
    fetchedAt: entry.fetchedAt,
    fromCache: options.fromCache,
    canForceReload,
    reloadAvailableAt: canForceReload ? null : reloadAvailableAt,
    reloadBlocked: Boolean(options.reloadBlocked),
  };
}

/**
 * Org hub snapshot: RSI org page + public member roster, cached for 30 minutes.
 * Pass `fresh: true` to force a reload — rejected until the cooldown elapses,
 * unless `bypassCooldown` (app owner / server admin).
 */
export async function fetchOrgHub(
  sid: string,
  options: { fresh?: boolean; bypassCooldown?: boolean } = {},
): Promise<OrgHubFetchResult> {
  if (!SID_PATTERN.test(sid)) {
    return {
      page: null,
      pageError: RSI_FAILURE_MESSAGES.not_found,
      members: [],
      totalRows: null,
      rosterError: RSI_FAILURE_MESSAGES.not_found,
      fetchedAt: null,
      fromCache: false,
      canForceReload: true,
      reloadAvailableAt: null,
      reloadBlocked: false,
    };
  }

  const key = orgHubCacheKey(sid);
  const now = Date.now();
  const hit = orgHubCache.get(key);

  if (hit && hit.expires > now) {
    if (!options.fresh) return hubMeta(hit, { fromCache: true });
    if (!options.bypassCooldown && now - hit.fetchedAt < ORG_HUB_TTL_MS) {
      return hubMeta(hit, { fromCache: true, reloadBlocked: true });
    }
  }

  const bundle = await loadOrgHubBundle(sid.toUpperCase());
  const entry: OrgHubCacheEntry = {
    bundle,
    fetchedAt: Date.now(),
    expires: Date.now() + ORG_HUB_TTL_MS,
  };
  orgHubCache.set(key, entry);
  if (orgHubCache.size > 100) {
    orgHubCache.delete(orgHubCache.keys().next().value as string);
  }
  return hubMeta(entry, { fromCache: false });
}

/** Peek hub cache timing without fetching (for UI cooldown). */
export function peekOrgHubCache(sid: string): {
  fetchedAt: number | null;
  canForceReload: boolean;
  reloadAvailableAt: number | null;
} | null {
  if (!SID_PATTERN.test(sid)) return null;
  const hit = orgHubCache.get(orgHubCacheKey(sid));
  if (!hit || hit.expires <= Date.now()) {
    return { fetchedAt: null, canForceReload: true, reloadAvailableAt: null };
  }
  const reloadAvailableAt = hit.fetchedAt + ORG_HUB_TTL_MS;
  const canForceReload = Date.now() >= reloadAvailableAt;
  return {
    fetchedAt: hit.fetchedAt,
    canForceReload,
    reloadAvailableAt: canForceReload ? null : reloadAvailableAt,
  };
}

/** Test hook: forget cached RSI responses. */
export function clearRsiCache(): void {
  profileCache.clear();
  memberCache.clear();
  organizationsCache.clear();
  orgPageCache.clear();
  orgRosterPreviewCache.clear();
  allMembersCache.clear();
  orgHubCache.clear();
}
