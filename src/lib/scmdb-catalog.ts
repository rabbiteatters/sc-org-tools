import { classifyMissionKind } from "./faction-catalog";
import {
  FALLBACK_SCMDB_BLUEPRINTS,
  FALLBACK_SCMDB_MISSIONS,
} from "./scmdb-catalog-fallback";
import {
  deriveMissionTags,
  formatCargoHint,
  isBrowseableTitle,
  mergeMissionGroup,
  missionMergeKey,
  preferDisplayTitle,
} from "./scmdb-mission-utils";
import {
  getScmdbPublicIndex,
  SCMDB_ATTRIBUTION,
  type ScmdbPublicIndex,
} from "./scmdb-public-data";
import type {
  ScmdbBlueprint,
  ScmdbBlueprintMaterial,
  ScmdbCatalogPayload,
  ScmdbMission,
  ScmdbMissionTag,
  ScmdbRelatedRef,
} from "./scmdb-types";
import type { CatalogSource } from "./craft-catalog-types";

export const SCW_MISSIONS_URL = "https://api.star-citizen.wiki/api/missions";
export const SCW_BLUEPRINTS_URL = "https://api.star-citizen.wiki/api/blueprints";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;
const PAGE_SIZE = 100;
/** Cover full wiki indexes (~1.8k missions / ~1.6k blueprints). */
const MAX_MISSION_PAGES = 20;
const MAX_BLUEPRINT_PAGES = 20;

type ScwStanding = {
  name?: string | null;
  min_reputation?: number | null;
};

type ScwMissionBlueprint = {
  name?: string | null;
  uuid?: string | null;
  link?: string | null;
};

type ScwHauling = {
  name?: string | null;
  min_amount?: number | null;
  max_amount?: number | null;
};

type ScwMission = {
  uuid?: string;
  title?: string;
  description?: string | null;
  mission_giver?: string | null;
  debug_name?: string | null;
  faction?: { name?: string | null; uuid?: string | null } | null;
  illegal?: boolean | null;
  has_combat?: boolean | null;
  has_hauling?: boolean | null;
  has_blueprints?: boolean | null;
  has_chain?: boolean | null;
  once_only?: boolean | null;
  blueprints?: ScwMissionBlueprint[] | null;
  min_standing?: ScwStanding | null;
  max_standing?: ScwStanding | null;
  min_standing_name?: string | null;
  max_standing_name?: string | null;
  reward_scope?: string | null;
  reward_min?: number | null;
  reward_currency?: string | null;
  reputation_amount?: number | null;
  star_systems?: string[] | null;
  max_players_per_instance?: number | null;
  variant_count?: number | null;
  rank_index?: number | null;
  hauling_summary?: ScwHauling[] | null;
  web_url?: string | null;
};

type ScwIngredient = {
  name?: string;
  quantity_scu?: number | null;
  quantity?: number | null;
};

type ScwBlueprint = {
  uuid?: string;
  output_name?: string;
  craft_time_label?: string | null;
  is_available_by_default?: boolean | null;
  unlocking_missions_count?: number | null;
  ingredients?: ScwIngredient[];
  output?: { type_label?: string | null; name?: string | null };
  web_url?: string | null;
};

type CacheState = {
  missions: ScmdbMission[];
  blueprints: ScmdbBlueprint[];
  fetchedAt: number;
  linkedPairs: number;
  missionRows: number;
  scmdbVersion: string | null;
};

let memoryCache: CacheState | null = null;

function isUsableTitle(title: string): boolean {
  const upper = title.toUpperCase();
  if (!title) return false;
  if (upper.includes("UNINITIALIZED")) return false;
  if (upper.includes("DO_NOT_USE")) return false;
  if (upper.includes("PLACEHOLDER")) return false;
  if (title.includes("<=") || title.includes("=>")) return false;
  return true;
}

function isPlaceholderStanding(name: string | null | undefined): boolean {
  if (!name) return false;
  const upper = name.toUpperCase();
  return (
    upper.includes("PLACEHOLDER") ||
    name.includes("<=") ||
    name.includes("=>")
  );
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

async function fetchPaged<T>(
  baseUrl: string,
  maxPages: number,
): Promise<T[]> {
  const separator = baseUrl.includes("?") ? "&" : "?";
  const first = await fetchJson<{
    data?: T[];
    meta?: { last_page?: number; total?: number };
  }>(`${baseUrl}${separator}page[size]=${PAGE_SIZE}&page[number]=1`);
  const lastPage = Math.max(1, first.meta?.last_page ?? 1);
  const pagesToFetch = Math.min(lastPage, maxPages);
  const rows = [...(first.data ?? [])];
  const pending: Promise<T[]>[] = [];
  for (let page = 2; page <= pagesToFetch; page += 1) {
    pending.push(
      fetchJson<{ data?: T[] }>(
        `${baseUrl}${separator}page[size]=${PAGE_SIZE}&page[number]=${page}`,
      ).then((body) => body.data ?? []),
    );
  }
  const rest = await Promise.all(pending);
  for (const chunk of rest) rows.push(...chunk);
  return rows;
}

function blueprintIdFromMissionLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const match = link.match(/\/blueprints\/([0-9a-f-]{36})/i);
  return match ? `scw-bp-${match[1]}` : null;
}

function ingredientQuantity(ingredient: ScwIngredient): number | null {
  if (
    typeof ingredient.quantity_scu === "number" &&
    Number.isFinite(ingredient.quantity_scu) &&
    ingredient.quantity_scu > 0
  ) {
    return ingredient.quantity_scu;
  }
  if (
    typeof ingredient.quantity === "number" &&
    Number.isFinite(ingredient.quantity) &&
    ingredient.quantity > 0
  ) {
    return ingredient.quantity;
  }
  return null;
}

function mapMissionMaterials(
  item: ScwBlueprint,
): ScmdbBlueprintMaterial[] {
  const materials: ScmdbBlueprintMaterial[] = [];
  for (const ingredient of item.ingredients ?? []) {
    const materialName = String(ingredient.name ?? "").trim();
    const qty = ingredientQuantity(ingredient);
    if (!materialName || qty == null) continue;
    materials.push({ materialName, quantityPerCraft: qty });
  }
  return materials;
}

function mapMission(
  raw: ScwMission,
  publicIndex: ScmdbPublicIndex | null,
): ScmdbMission | null {
  const uuid = String(raw.uuid ?? "").trim();
  const title = String(raw.title ?? "").trim();
  if (!uuid || !isUsableTitle(title) || !isBrowseableTitle(title)) return null;

  const enrichment = publicIndex?.byUuid.get(uuid) ?? null;
  const minStandingName =
    String(raw.min_standing_name ?? raw.min_standing?.name ?? "").trim() ||
    null;
  const maxStandingName =
    String(raw.max_standing_name ?? raw.max_standing?.name ?? "").trim() ||
    null;
  const minRepRaw = raw.min_standing?.min_reputation;
  const maxRepRaw = raw.max_standing?.min_reputation;
  const minRep =
    typeof minRepRaw === "number" && Number.isFinite(minRepRaw)
      ? minRepRaw
      : null;
  const maxRep =
    typeof maxRepRaw === "number" && Number.isFinite(maxRepRaw)
      ? maxRepRaw
      : null;
  const placeholder = isPlaceholderStanding(minStandingName);
  const repRequirementUnknown =
    placeholder || (minRep == null && !minStandingName);

  const relatedBlueprints: ScmdbRelatedRef[] = [];
  for (const bp of raw.blueprints ?? []) {
    const name = String(bp.name ?? "").trim();
    const id = blueprintIdFromMissionLink(bp.link ?? null);
    if (!name || !id) continue;
    relatedBlueprints.push({ id, name });
  }

  const debugName = raw.debug_name?.trim() || enrichment?.debugName || null;
  const illegal =
    enrichment?.illegal != null ? enrichment.illegal : Boolean(raw.illegal);
  const hasChain = Boolean(raw.has_chain);
  const onceOnly = Boolean(raw.once_only) || Boolean(enrichment?.onceOnly);
  const systems = [
    ...new Set(
      [
        ...(raw.star_systems ?? []).map((value) => String(value).trim()),
        ...(enrichment?.systems ?? []),
      ].filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const kind =
    enrichment?.missionType?.trim() ||
    classifyMissionKind({
      uuid: raw.uuid,
      title: raw.title,
      mission_giver: raw.mission_giver,
      debug_name: raw.debug_name,
      faction: raw.faction,
      has_combat: raw.has_combat,
      has_hauling: raw.has_hauling,
      illegal: raw.illegal,
      min_standing: raw.min_standing,
      reward_scope: raw.reward_scope,
    });

  const rewardMin =
    typeof raw.reward_min === "number" && Number.isFinite(raw.reward_min)
      ? raw.reward_min
      : null;
  const rewardAuec =
    enrichment?.rewardUEC != null && enrichment.rewardUEC > 0
      ? enrichment.rewardUEC
      : rewardMin != null && rewardMin > 0
        ? rewardMin
        : null;

  const baseXp =
    enrichment?.baseXp != null
      ? enrichment.baseXp
      : typeof raw.reputation_amount === "number" &&
          Number.isFinite(raw.reputation_amount)
        ? raw.reputation_amount
        : null;

  const partyMax =
    enrichment?.maxPlayersPerInstance != null
      ? enrichment.maxPlayersPerInstance
      : typeof raw.max_players_per_instance === "number"
        ? raw.max_players_per_instance
        : null;

  const displayTitle = preferDisplayTitle(title, enrichment?.title);
  const variantBonus =
    typeof raw.variant_count === "number" && raw.variant_count > 0
      ? raw.variant_count
      : 0;
  const instanceCount = Math.max(
    1,
    enrichment?.instanceCount ?? 1,
    1 + variantBonus,
  );

  const tags = deriveMissionTags({
    illegal,
    hasChain,
    onceOnly,
    debugName,
    title: displayTitle,
    partyMax,
    rankIndex: raw.rank_index,
  });

  return {
    id: `scw-ms-${uuid}`,
    title,
    displayTitle,
    description: raw.description?.trim() || null,
    missionGiver:
      enrichment?.contractorName?.trim() ||
      raw.mission_giver?.trim() ||
      null,
    kind,
    factionId: raw.faction?.uuid?.trim() || null,
    factionName: raw.faction?.name?.trim() || null,
    minRep: placeholder ? null : minRep,
    minStandingName: placeholder ? null : minStandingName,
    maxRep,
    maxStandingName: isPlaceholderStanding(maxStandingName)
      ? null
      : maxStandingName,
    repRequirementUnknown,
    illegal,
    hasCombat: Boolean(raw.has_combat),
    hasHauling: Boolean(raw.has_hauling),
    hasBlueprints: Boolean(raw.has_blueprints) || relatedBlueprints.length > 0,
    hasChain,
    onceOnly,
    systems,
    tags,
    rewardScope: raw.reward_scope?.trim() || null,
    rewardMin,
    rewardCurrency: raw.reward_currency?.trim() || null,
    rewardAuec,
    baseXp,
    partyMax,
    cargoHint: formatCargoHint(raw.hauling_summary),
    mergeCount: 1,
    instanceCount,
    debugName,
    webUrl: raw.web_url?.trim() || null,
    relatedBlueprints,
    memberIds: [`scw-ms-${uuid}`],
  };
}

function mapBlueprint(raw: ScwBlueprint): ScmdbBlueprint | null {
  const uuid = String(raw.uuid ?? "").trim();
  const name = String(raw.output_name ?? raw.output?.name ?? "").trim();
  if (!uuid || !isUsableTitle(name)) return null;
  const materials = mapMissionMaterials(raw);
  if (materials.length === 0) return null;
  const typeLabel = raw.output?.type_label?.trim() || null;
  const craftTime = raw.craft_time_label?.trim() || null;
  return {
    id: `scw-bp-${uuid}`,
    name,
    kind: "blueprint",
    description: [typeLabel, craftTime ? `Craft time ${craftTime}` : null]
      .filter(Boolean)
      .join(" · ") || null,
    typeLabel,
    craftTimeLabel: craftTime,
    availableByDefault:
      typeof raw.is_available_by_default === "boolean"
        ? raw.is_available_by_default
        : null,
    unlockingMissionsCount:
      typeof raw.unlocking_missions_count === "number"
        ? raw.unlocking_missions_count
        : 0,
    materials,
    webUrl: raw.web_url?.trim() || null,
    relatedMissions: [],
  };
}

function linkMissionsAndBlueprints(
  missions: ScmdbMission[],
  blueprints: ScmdbBlueprint[],
): number {
  const byId = new Map(blueprints.map((bp) => [bp.id, bp]));
  let linkedPairs = 0;
  for (const mission of missions) {
    for (const ref of mission.relatedBlueprints) {
      const bp = byId.get(ref.id);
      if (!bp) continue;
      linkedPairs += 1;
      if (!bp.relatedMissions.some((entry) => entry.id === mission.id)) {
        bp.relatedMissions.push({
          id: mission.id,
          name: mission.displayTitle || mission.title,
        });
      }
      // Also link folded member ids so detail navigation stays stable.
      for (const memberId of mission.memberIds) {
        if (
          memberId !== mission.id &&
          !bp.relatedMissions.some((entry) => entry.id === memberId)
        ) {
          // Keep primary mission id only for navigation.
        }
      }
    }
  }
  for (const bp of blueprints) {
    bp.relatedMissions.sort((a, b) => a.name.localeCompare(b.name));
  }
  return linkedPairs;
}

function mergeSimilarMissions(missions: ScmdbMission[]): ScmdbMission[] {
  const groups = new Map<string, ScmdbMission[]>();
  for (const mission of missions) {
    const key = missionMergeKey(mission);
    const bucket = groups.get(key);
    if (bucket) bucket.push(mission);
    else groups.set(key, [mission]);
  }
  return [...groups.values()]
    .map((group) => (group.length === 1 ? group[0] : mergeMissionGroup(group)))
    .sort((a, b) =>
      (a.displayTitle || a.title).localeCompare(b.displayTitle || b.title),
    );
}

function uniqueSorted(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
    .sort((a, b) => a.localeCompare(b));
}

function uniqueTags(missions: ScmdbMission[]): ScmdbMissionTag[] {
  const order: ScmdbMissionTag[] = [
    "ILLEGAL",
    "LOCKOUT",
    "BOARD",
    "CHAIN",
    "UNIQUE",
    "STARTER",
    "SOLO",
  ];
  const present = new Set(missions.flatMap((mission) => mission.tags));
  return order.filter((tag) => present.has(tag));
}

function payloadFrom(
  missions: ScmdbMission[],
  blueprints: ScmdbBlueprint[],
  source: CatalogSource,
  fetchedAt: number | null,
  statusMessage: string,
  linkedPairs: number,
  missionRows: number,
  scmdbVersion: string | null,
): ScmdbCatalogPayload {
  return {
    missions,
    blueprints,
    source,
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    attribution: SCMDB_ATTRIBUTION,
    scmdbVersion,
    counts: {
      missions: missions.length,
      missionRows,
      blueprints: blueprints.length,
      linkedPairs,
    },
    kinds: uniqueSorted(missions.map((mission) => mission.kind)),
    givers: uniqueSorted(missions.map((mission) => mission.missionGiver)),
    systems: uniqueSorted(missions.flatMap((mission) => mission.systems)),
    tags: uniqueTags(missions),
  };
}

function normalizeFallbackMission(mission: ScmdbMission): ScmdbMission {
  return {
    ...mission,
    displayTitle: mission.displayTitle || mission.title,
    hasChain: mission.hasChain ?? false,
    onceOnly: mission.onceOnly ?? false,
    systems: mission.systems ?? [],
    tags: mission.tags ?? [],
    rewardAuec: mission.rewardAuec ?? mission.rewardMin,
    baseXp: mission.baseXp ?? null,
    partyMax: mission.partyMax ?? null,
    cargoHint: mission.cargoHint ?? null,
    mergeCount: mission.mergeCount ?? 1,
    instanceCount: mission.instanceCount ?? 1,
    debugName: mission.debugName ?? null,
    memberIds: mission.memberIds?.length ? mission.memberIds : [mission.id],
    relatedBlueprints: [...mission.relatedBlueprints],
  };
}

async function fetchLiveCatalog(): Promise<CacheState> {
  const [rawMissions, rawBlueprints, publicIndex] = await Promise.all([
    fetchPaged<ScwMission>(SCW_MISSIONS_URL, MAX_MISSION_PAGES),
    fetchPaged<ScwBlueprint>(SCW_BLUEPRINTS_URL, MAX_BLUEPRINT_PAGES),
    getScmdbPublicIndex(),
  ]);

  const mapped = rawMissions
    .map((row) => mapMission(row, publicIndex))
    .filter((row): row is ScmdbMission => row !== null);

  const missionRows = mapped.length;
  const missions = mergeSimilarMissions(mapped);

  const blueprints = rawBlueprints
    .map(mapBlueprint)
    .filter((row): row is ScmdbBlueprint => row !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (missions.length === 0 && blueprints.length === 0) {
    throw new Error("Star Citizen Wiki returned no SCMDB catalog rows");
  }

  const linkedPairs = linkMissionsAndBlueprints(missions, blueprints);
  return {
    missions,
    blueprints,
    fetchedAt: Date.now(),
    linkedPairs,
    missionRows,
    scmdbVersion: publicIndex?.version ?? null,
  };
}

function fallbackPayload(reason: string): ScmdbCatalogPayload {
  const missions = mergeSimilarMissions(
    FALLBACK_SCMDB_MISSIONS.map(normalizeFallbackMission),
  );
  const blueprints = FALLBACK_SCMDB_BLUEPRINTS.map((bp) => ({
    ...bp,
    materials: [...bp.materials],
    relatedMissions: [...bp.relatedMissions],
  }));
  const linkedPairs = linkMissionsAndBlueprints(missions, blueprints);
  return payloadFrom(
    missions,
    blueprints,
    "fallback",
    null,
    `Wiki unavailable (${reason}); serving bundled SCMDB seed fallback.`,
    linkedPairs,
    FALLBACK_SCMDB_MISSIONS.length,
    null,
  );
}

/** Full missions + blueprints browser catalog with cache / fallback. */
export async function getScmdbCatalog(): Promise<ScmdbCatalogPayload> {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return payloadFrom(
      memoryCache.missions,
      memoryCache.blueprints,
      "cached",
      memoryCache.fetchedAt,
      `Cached catalog (${memoryCache.missions.length} merged of ${memoryCache.missionRows} Wiki rows, ${memoryCache.blueprints.length} blueprints, ${memoryCache.linkedPairs} links` +
        (memoryCache.scmdbVersion
          ? `; SCMDB ${memoryCache.scmdbVersion}`
          : "") +
        ").",
      memoryCache.linkedPairs,
      memoryCache.missionRows,
      memoryCache.scmdbVersion,
    );
  }

  try {
    const live = await fetchLiveCatalog();
    memoryCache = live;
    return payloadFrom(
      live.missions,
      live.blueprints,
      "live",
      live.fetchedAt,
      `Live Wiki index (${live.missions.length} merged of ${live.missionRows} rows, ${live.blueprints.length} blueprints, ${live.linkedPairs} links` +
        (live.scmdbVersion ? `; enriched with SCMDB ${live.scmdbVersion}` : "") +
        `; up to ${MAX_MISSION_PAGES}/${MAX_BLUEPRINT_PAGES} pages).`,
      live.linkedPairs,
      live.missionRows,
      live.scmdbVersion,
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown SCMDB fetch error";
    if (memoryCache) {
      return payloadFrom(
        memoryCache.missions,
        memoryCache.blueprints,
        "cached",
        memoryCache.fetchedAt,
        `Wiki unavailable (${reason}); serving last successful cache.`,
        memoryCache.linkedPairs,
        memoryCache.missionRows,
        memoryCache.scmdbVersion,
      );
    }
    return fallbackPayload(reason);
  }
}

export { MAX_MISSION_PAGES, MAX_BLUEPRINT_PAGES };
