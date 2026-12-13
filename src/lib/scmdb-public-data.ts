/**
 * Optional SCMDB public dataset enrichment.
 * Sources (no login): GitHub mirror first, then scmdb.net/data.
 * CC BY-NC-ND 4.0 — fetch + attribute; do not redistribute raw dumps.
 */

export type ScmdbPublicMission = {
  id: string;
  title: string;
  missionType: string | null;
  contractorName: string | null;
  systems: string[];
  illegal: boolean | null;
  rewardUEC: number | null;
  baseXp: number | null;
  maxPlayersPerInstance: number | null;
  onceOnly: boolean;
  debugName: string | null;
  instanceCount: number;
  titleLocKey: string | null;
  canBeShared: boolean | null;
};

export type ScmdbPublicIndex = {
  version: string;
  byUuid: Map<string, ScmdbPublicMission>;
  fetchedAt: number;
};

const MIRROR_BASE =
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data";
const SCMDB_BASE = "https://scmdb.net/data";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 45_000;

type VersionRow = { version?: string; file?: string };

type RawStanding = { minReputation?: number | null; name?: string | null };

type RawContract = {
  id?: string;
  title?: string | null;
  missionType?: string | null;
  contractorName?: string | null;
  systems?: string[] | null;
  availableSystems?: string[] | null;
  illegal?: boolean | null;
  rewardUEC?: number | null;
  maxPlayersPerInstance?: number | null;
  onceOnly?: boolean | null;
  debugName?: string | null;
  titleLocKey?: string | null;
  canBeShared?: boolean | null;
  contractDefinitionIds?: string[] | null;
  factionRewardsIndex?: number | null;
  minStanding?: RawStanding | null;
};

type RawMerged = {
  version?: string;
  contracts?: RawContract[];
  legacyContracts?: RawContract[];
  factionRewardsPools?: Array<
    Array<{ amount?: number | null }> | { amount?: number | null }
  >;
};

let memoryIndex: ScmdbPublicIndex | null = null;
let memoryFailureAt = 0;

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    // Large merged dumps exceed Next's 2MB data cache — rely on process memory.
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    const buffer = await response.arrayBuffer();
    // scmdb.net may return the SPA HTML with HTTP 200 for missing files.
    const head = new TextDecoder().decode(buffer.slice(0, 32)).trimStart();
    if (head.startsWith("<!DOCTYPE") || head.startsWith("<html")) {
      throw new Error(`Non-JSON page for ${url}`);
    }
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonFromBases<T>(path: string): Promise<T> {
  const errors: string[] = [];
  for (const base of [MIRROR_BASE, SCMDB_BASE]) {
    try {
      const bytes = await fetchBytes(`${base}/${path}`);
      return JSON.parse(new TextDecoder().decode(bytes)) as T;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors.join(" | "));
}

function pickLiveVersion(versions: VersionRow[]): VersionRow | null {
  const live = versions.find((row) =>
    String(row.version ?? "")
      .toLowerCase()
      .includes("-live."),
  );
  return live ?? versions[0] ?? null;
}

function poolXp(
  pools: RawMerged["factionRewardsPools"],
  index: number | null | undefined,
): number | null {
  if (pools == null || index == null || index < 0 || index >= pools.length) {
    return null;
  }
  const entry = pools[index];
  if (Array.isArray(entry)) {
    const amounts = entry
      .map((row) => row?.amount)
      .filter((value): value is number => typeof value === "number");
    return amounts.length ? Math.max(...amounts) : null;
  }
  if (entry && typeof entry.amount === "number") return entry.amount;
  return null;
}

function indexMerged(raw: RawMerged, version: string): ScmdbPublicIndex {
  const byUuid = new Map<string, ScmdbPublicMission>();
  const rows = [...(raw.contracts ?? []), ...(raw.legacyContracts ?? [])];

  for (const contract of rows) {
    const primaryId = String(contract.id ?? "").trim();
    if (!primaryId) continue;
    const memberIds = [
      primaryId,
      ...(contract.contractDefinitionIds ?? []).map((id) => String(id).trim()),
    ].filter(Boolean);
    const systems = [
      ...new Set(
        [...(contract.systems ?? []), ...(contract.availableSystems ?? [])]
          .map((value) => String(value).trim())
          .filter(Boolean),
      ),
    ];
    const mission: ScmdbPublicMission = {
      id: primaryId,
      title: String(contract.title ?? "").trim() || primaryId,
      missionType: contract.missionType?.trim() || null,
      contractorName: contract.contractorName?.trim() || null,
      systems,
      illegal: typeof contract.illegal === "boolean" ? contract.illegal : null,
      rewardUEC:
        typeof contract.rewardUEC === "number" &&
        Number.isFinite(contract.rewardUEC)
          ? contract.rewardUEC
          : null,
      baseXp: poolXp(raw.factionRewardsPools, contract.factionRewardsIndex),
      maxPlayersPerInstance:
        typeof contract.maxPlayersPerInstance === "number"
          ? contract.maxPlayersPerInstance
          : null,
      onceOnly: Boolean(contract.onceOnly),
      debugName: contract.debugName?.trim() || null,
      instanceCount: Math.max(1, memberIds.length),
      titleLocKey: contract.titleLocKey?.trim() || null,
      canBeShared:
        typeof contract.canBeShared === "boolean"
          ? contract.canBeShared
          : null,
    };

    for (const id of memberIds) {
      const existing = byUuid.get(id);
      if (!existing || mission.instanceCount >= existing.instanceCount) {
        byUuid.set(id, mission);
      }
    }
  }

  return {
    version: raw.version?.trim() || version,
    byUuid,
    fetchedAt: Date.now(),
  };
}

/** Fetch slim SCMDB public mission index (cached). Returns null on failure. */
export async function getScmdbPublicIndex(): Promise<ScmdbPublicIndex | null> {
  if (process.env.SCMDB_ENRICHMENT === "0") return null;
  const now = Date.now();
  if (memoryIndex && now - memoryIndex.fetchedAt < CACHE_TTL_MS) {
    return memoryIndex;
  }
  // Brief cool-down after hard failures so Wiki-only path stays snappy.
  if (!memoryIndex && now - memoryFailureAt < 5 * 60 * 1000) {
    return null;
  }

  try {
    const versions = await fetchJsonFromBases<VersionRow[]>("versions.json");
    if (!Array.isArray(versions) || versions.length === 0) {
      throw new Error("SCMDB versions.json empty");
    }
    const selected = pickLiveVersion(versions);
    if (!selected?.file || !selected.version) {
      throw new Error("SCMDB version entry missing file");
    }
    const merged = await fetchJsonFromBases<RawMerged>(selected.file);
    memoryIndex = indexMerged(merged, selected.version);
    return memoryIndex;
  } catch {
    memoryFailureAt = now;
    return memoryIndex;
  }
}

export const SCMDB_ATTRIBUTION =
  "Mission browse enriched with public SCMDB data (https://scmdb.net/, CC BY-NC-ND 4.0) when reachable — cached in memory, not redistributed.";
