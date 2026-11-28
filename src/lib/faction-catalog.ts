import { FALLBACK_FACTIONS } from "./faction-catalog-fallback";
import type {
  FactionCatalogPayload,
  FactionCatalogSource,
  FactionInfo,
  FactionMissionKind,
  FactionStanding,
} from "./faction-types";

export const SCW_FACTIONS_URL =
  "https://api.star-citizen.wiki/api/factions?filter[has_reputation]=true";
export const SCW_MISSIONS_URL = "https://api.star-citizen.wiki/api/missions";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;
const DETAIL_CONCURRENCY = 6;
const MISSION_PAGE_SIZE = 100;
/** Cap mission pages so first load stays reasonable; kinds still cover major orgs. */
const MAX_MISSION_PAGES = 12;

type ScwFactionIndex = {
  uuid?: string;
  name?: string;
  faction_type?: string | null;
  lawful?: boolean | null;
  has_reputation?: boolean;
  area?: string | null;
  focus?: string | null;
  description?: string | null;
  headquarters?: string | null;
};

type ScwStanding = {
  name?: string | null;
  display_name?: string | null;
  min_reputation?: number | null;
};

type ScwFactionDetail = ScwFactionIndex & {
  reputation_ladder?: {
    standings?: ScwStanding[] | null;
  } | null;
};

type ScwMissionIndex = {
  uuid?: string;
  title?: string;
  mission_giver?: string | null;
  debug_name?: string | null;
  faction?: { name?: string | null; uuid?: string | null } | null;
  has_combat?: boolean | null;
  has_hauling?: boolean | null;
  illegal?: boolean | null;
  min_standing?: { name?: string | null; min_reputation?: number | null } | null;
  reward_scope?: string | null;
};

type CacheState = {
  factions: FactionInfo[];
  missionKinds: string[];
  fetchedAt: number;
};

let memoryCache: CacheState | null = null;

function isUsableName(name: string): boolean {
  const upper = name.toUpperCase();
  if (!name) return false;
  if (upper.includes("PLACEHOLDER")) return false;
  if (upper.includes("UNINITIALIZED")) return false;
  if (upper.includes("DO_NOT_USE")) return false;
  if (name.includes("<=") || name.includes("=>")) return false;
  return true;
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      next: { revalidate: 21600 },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function mapStandings(detail: ScwFactionDetail | null): FactionStanding[] {
  const raw = detail?.reputation_ladder?.standings ?? [];
  const mapped = raw
    .map((standing) => {
      const displayName = String(
        standing.display_name ?? standing.name ?? "",
      ).trim();
      const min =
        typeof standing.min_reputation === "number" &&
        Number.isFinite(standing.min_reputation)
          ? standing.min_reputation
          : null;
      if (!displayName || min == null) return null;
      if (!isUsableName(displayName) && displayName !== "Hostile") return null;
      return {
        name: String(standing.name ?? displayName),
        displayName,
        minReputation: min,
      };
    })
    .filter((row): row is FactionStanding => row !== null);
  return mapped.sort((a, b) => a.minReputation - b.minReputation);
}

/** Infer mission kind from list fields (detail.mission_type is not on index). */
export function classifyMissionKind(mission: ScwMissionIndex): string {
  const debug = String(mission.debug_name ?? "");
  const title = String(mission.title ?? "");
  const scope = String(mission.reward_scope ?? "");
  const blob = `${debug} ${title} ${scope}`.toLowerCase();

  if (
    blob.includes("wikelo") ||
    blob.includes("thecollector") ||
    blob.includes("emporium")
  ) {
    return "Wikelo";
  }
  if (
    blob.includes("bounty") ||
    blob.includes("eliminatespecific") ||
    blob.includes("eliminateall") ||
    blob.includes("eliminateboss")
  ) {
    return "Bounty Hunter";
  }
  if (
    blob.includes("assassination") ||
    blob.includes("mercenary") ||
    blob.includes("killship") ||
    blob.includes("criminalkills") ||
    blob.includes("shipambush") ||
    blob.includes("defendship") ||
    blob.includes("escortship")
  ) {
    return "Mercenary";
  }
  if (
    blob.includes("salvage") ||
    blob.includes("recovercargo") ||
    blob.includes("fpssalvage")
  ) {
    return "Salvage";
  }
  if (
    blob.includes("hauling") ||
    blob.includes("bulk") ||
    blob.includes("supply") ||
    blob.includes("linehaul")
  ) {
    return "Hauling";
  }
  if (
    blob.includes("delivery") ||
    blob.includes("courier") ||
    blob.includes("drugproduction")
  ) {
    return "Delivery";
  }
  if (
    blob.includes("collection") ||
    blob.includes("harvest") ||
    blob.includes("resourcegathering") ||
    blob.includes("collect")
  ) {
    return "Collection";
  }
  if (
    blob.includes("maintenance") ||
    blob.includes("commarray") ||
    blob.includes("repair")
  ) {
    return "Maintenance";
  }
  if (blob.includes("investigation") || blob.includes("intel")) {
    return "Investigation";
  }
  if (blob.includes("racing") || blob.includes("race")) {
    return "Racing";
  }
  if (mission.has_hauling) return "Hauling";
  if (mission.has_combat) return "Mercenary";
  if (mission.illegal) return "Delivery";
  return "General";
}

type KindAgg = Map<string, { unlockRep: number; missionCount: number }>;

function recordKind(
  byFaction: Map<string, KindAgg>,
  factionId: string,
  kind: string,
  unlockRep: number,
) {
  let kinds = byFaction.get(factionId);
  if (!kinds) {
    kinds = new Map();
    byFaction.set(factionId, kinds);
  }
  const prev = kinds.get(kind);
  if (!prev) {
    kinds.set(kind, { unlockRep, missionCount: 1 });
    return;
  }
  kinds.set(kind, {
    unlockRep: Math.min(prev.unlockRep, unlockRep),
    missionCount: prev.missionCount + 1,
  });
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await mapper(items[current]);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

async function fetchFactionIndex(): Promise<ScwFactionIndex[]> {
  const first = await fetchJson<{
    data?: ScwFactionIndex[];
    meta?: { last_page?: number };
  }>(`${SCW_FACTIONS_URL}&page[size]=50&page[number]=1`);
  const pages = Math.max(1, first.meta?.last_page ?? 1);
  const rows = [...(first.data ?? [])];
  for (let page = 2; page <= pages; page += 1) {
    const next = await fetchJson<{ data?: ScwFactionIndex[] }>(
      `${SCW_FACTIONS_URL}&page[size]=50&page[number]=${page}`,
    );
    rows.push(...(next.data ?? []));
  }
  return rows.filter((row) => isUsableName(String(row.name ?? "").trim()));
}

async function fetchFactionDetail(
  uuid: string,
): Promise<ScwFactionDetail | null> {
  try {
    const body = await fetchJson<{ data?: ScwFactionDetail }>(
      `https://api.star-citizen.wiki/api/factions/${uuid}`,
    );
    return body.data ?? null;
  } catch {
    return null;
  }
}

async function fetchMissionKindMap(): Promise<Map<string, KindAgg>> {
  const first = await fetchJson<{
    data?: ScwMissionIndex[];
    meta?: { last_page?: number; total?: number };
  }>(
    `${SCW_MISSIONS_URL}?page[size]=${MISSION_PAGE_SIZE}&page[number]=1`,
  );
  const lastPage = Math.max(1, first.meta?.last_page ?? 1);
  const pagesToFetch = Math.min(lastPage, MAX_MISSION_PAGES);
  const missions = [...(first.data ?? [])];
  const pending: Promise<ScwMissionIndex[]>[] = [];
  for (let page = 2; page <= pagesToFetch; page += 1) {
    pending.push(
      fetchJson<{ data?: ScwMissionIndex[] }>(
        `${SCW_MISSIONS_URL}?page[size]=${MISSION_PAGE_SIZE}&page[number]=${page}`,
      ).then((body) => body.data ?? []),
    );
  }
  const rest = await Promise.all(pending);
  for (const chunk of rest) missions.push(...chunk);

  const byFaction = new Map<string, KindAgg>();
  for (const mission of missions) {
    const factionId = String(mission.faction?.uuid ?? "").trim();
    if (!factionId) continue;
    const kind = classifyMissionKind(mission);
    const unlock =
      typeof mission.min_standing?.min_reputation === "number" &&
      Number.isFinite(mission.min_standing.min_reputation)
        ? Math.max(0, mission.min_standing.min_reputation)
        : 0;
    recordKind(byFaction, factionId, kind, unlock);
  }
  return byFaction;
}

function toMissionKinds(agg: KindAgg | undefined): FactionMissionKind[] {
  if (!agg) return [];
  return [...agg.entries()]
    .map(([kind, info]) => ({
      kind,
      unlockRep: info.unlockRep,
      missionCount: info.missionCount,
    }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
}

async function fetchLiveFactions(): Promise<{
  factions: FactionInfo[];
  missionKinds: string[];
}> {
  const [index, kindMap] = await Promise.all([
    fetchFactionIndex(),
    fetchMissionKindMap(),
  ]);
  if (index.length === 0) {
    throw new Error("Star Citizen Wiki returned no reputation factions");
  }

  const details = await mapPool(index, DETAIL_CONCURRENCY, async (row) => {
    const uuid = String(row.uuid ?? "").trim();
    if (!uuid) return { row, detail: null as ScwFactionDetail | null };
    const detail = await fetchFactionDetail(uuid);
    return { row, detail };
  });

  const factions: FactionInfo[] = [];
  const kindSet = new Set<string>();

  for (const { row, detail } of details) {
    const uuid = String(row.uuid ?? detail?.uuid ?? "").trim();
    const name = String(row.name ?? detail?.name ?? "").trim();
    if (!uuid || !isUsableName(name)) continue;
    const missionKinds = toMissionKinds(kindMap.get(uuid));
    for (const entry of missionKinds) kindSet.add(entry.kind);
    factions.push({
      id: uuid,
      name,
      factionType: detail?.faction_type ?? row.faction_type ?? null,
      lawful:
        typeof detail?.lawful === "boolean"
          ? detail.lawful
          : typeof row.lawful === "boolean"
            ? row.lawful
            : null,
      area: detail?.area ?? row.area ?? null,
      focus: detail?.focus ?? row.focus ?? null,
      description: detail?.description ?? row.description ?? null,
      hasReputation: true,
      standings: mapStandings(detail),
      missionKinds,
      source: "live",
    });
  }

  if (factions.length === 0) {
    throw new Error("No usable reputation factions after filtering");
  }

  factions.sort((a, b) => a.name.localeCompare(b.name));
  return {
    factions,
    missionKinds: [...kindSet].sort((a, b) => a.localeCompare(b)),
  };
}

function payloadFrom(
  factions: FactionInfo[],
  missionKinds: string[],
  source: FactionCatalogSource,
  fetchedAt: number | null,
  statusMessage: string,
): FactionCatalogPayload {
  return {
    factions,
    missionKinds,
    source,
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    counts: {
      factions: factions.length,
      withMissions: factions.filter((f) => f.missionKinds.length > 0).length,
    },
  };
}

function fallbackPayload(reason: string): FactionCatalogPayload {
  const kinds = new Set<string>();
  for (const faction of FALLBACK_FACTIONS) {
    for (const entry of faction.missionKinds) kinds.add(entry.kind);
  }
  return payloadFrom(
    FALLBACK_FACTIONS,
    [...kinds].sort((a, b) => a.localeCompare(b)),
    "fallback",
    null,
    `Wiki unavailable (${reason}); serving bundled faction seed fallback.`,
  );
}

/** Live / cached / fallback faction catalog with mission-kind unlock hints. */
export async function getFactionCatalog(): Promise<FactionCatalogPayload> {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return payloadFrom(
      memoryCache.factions,
      memoryCache.missionKinds,
      "cached",
      memoryCache.fetchedAt,
      `Cached Star Citizen Wiki factions (${memoryCache.factions.length}) with mission-kind map.`,
    );
  }

  try {
    const live = await fetchLiveFactions();
    memoryCache = {
      factions: live.factions,
      missionKinds: live.missionKinds,
      fetchedAt: Date.now(),
    };
    return payloadFrom(
      live.factions,
      live.missionKinds,
      "live",
      memoryCache.fetchedAt,
      `Live from Star Citizen Wiki (${live.factions.length} reputation factions, ${live.missionKinds.length} mission kinds` +
        `; first ${MAX_MISSION_PAGES} mission pages).`,
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown faction fetch error";
    if (memoryCache) {
      return payloadFrom(
        memoryCache.factions,
        memoryCache.missionKinds,
        "cached",
        memoryCache.fetchedAt,
        `Wiki unavailable (${reason}); serving last successful cache.`,
      );
    }
    return fallbackPayload(reason);
  }
}

export function findFaction(
  catalog: FactionCatalogPayload,
  factionId: string,
): FactionInfo | null {
  return catalog.factions.find((faction) => faction.id === factionId) ?? null;
}

export { unlockRepForKind } from "./faction-catalog-client";
