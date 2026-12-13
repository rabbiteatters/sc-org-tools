import {
  FALLBACK_ORE_QUALITY,
  FALLBACK_ORE_QUALITY_EXTRACTED,
  FALLBACK_ORE_QUALITY_VERSION,
} from "./ore-quality-fallback";
import {
  QUALITY_BANDS,
  isValidOreValues,
  oreKey,
  type OreQualityEntry,
  type OreQualityPayload,
} from "./ore-quality-types";

/**
 * Per-ore quality tables (Star Citizen 4.8+).
 *
 * Live sources, tried in order:
 *  1. SCMDB `mining_data-<live version>.json` (GitHub mirror, then scmdb.net) -
 *     CC BY-NC-ND 4.0, fetched at runtime and cached in memory, never
 *     redistributed.
 *  2. Dumper's Repo `game-quality-bands.json` - Apache-2.0, extracted straight
 *     from the game files.
 * Both were cross-checked value-for-value; the bundled snapshot is derived from
 * the Apache-2.0 source only.
 */

const SCMDB_MIRROR_BASE =
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data";
const SCMDB_BASE = "https://scmdb.net/data";
const DUMPERS_URL =
  "https://raw.githubusercontent.com/Sinedrone-Sentinel/dumpers_repo/main/src/data/game-quality-bands.json";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;

export const ORE_QUALITY_ATTRIBUTION =
  "Ore quality tables: SCMDB (scmdb.net, CC BY-NC-ND 4.0) and Dumper's Repo (Apache-2.0), both extracted from Star Citizen game data. Star Citizen is a trademark of Cloud Imperium Rights LLC.";

type Loaded = {
  ores: OreQualityEntry[];
  provider: "scmdb" | "dumpers-repo";
  gameVersion: string | null;
  fetchedAt: number;
};

let memoryCache: Loaded | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFirst<T>(urls: string[]): Promise<T> {
  let lastError: unknown = null;
  for (const url of urls) {
    try {
      return await fetchJson<T>(url);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("fetch failed");
}

function sortOres(ores: Iterable<OreQualityEntry>): OreQualityEntry[] {
  return [...ores].sort((a, b) => a.name.localeCompare(b.name));
}

type ScmdbVersionRow = { version?: string };
type ScmdbMining = {
  version?: string;
  mineableElements?: Record<
    string,
    { name?: string; materialName?: string; qualityBands?: number[] }
  >;
};

async function loadFromScmdb(): Promise<Omit<Loaded, "fetchedAt">> {
  const versions = await fetchFirst<ScmdbVersionRow[]>([
    `${SCMDB_MIRROR_BASE}/versions.json`,
    `${SCMDB_BASE}/versions.json`,
  ]);
  const live =
    versions.find((row) => /-live\./.test(row.version ?? ""))?.version ??
    versions[0]?.version;
  if (!live) throw new Error("SCMDB versions.json is empty");
  const mining = await fetchFirst<ScmdbMining>([
    `${SCMDB_MIRROR_BASE}/mining_data-${live}.json`,
    `${SCMDB_BASE}/mining_data-${live}.json`,
  ]);
  const ores = new Map<string, OreQualityEntry>();
  for (const element of Object.values(mining.mineableElements ?? {})) {
    const rawName = (element.materialName || element.name || "").trim();
    if (!rawName || !isValidOreValues(element.qualityBands)) continue;
    const key = oreKey(rawName);
    if (ores.has(key)) continue;
    const name =
      key === "ice" ? "Ice" : rawName.replace(/\s*\(\s*pure\s*\)\s*$/i, "");
    ores.set(key, { key, name, values: element.qualityBands });
  }
  if (ores.size === 0) throw new Error("SCMDB mining_data had no ore tables");
  return {
    ores: sortOres(ores.values()),
    provider: "scmdb",
    gameVersion: mining.version ?? live,
  };
}

type DumpersBands = {
  _extracted?: string;
  qualityBands?: Record<string, { name?: string }>;
  bandThresholds?: Record<string, number[]>;
};

async function loadFromDumpers(): Promise<Omit<Loaded, "fetchedAt">> {
  const data = await fetchJson<DumpersBands>(DUMPERS_URL);
  const ores = new Map<string, OreQualityEntry>();
  for (const [rawKey, values] of Object.entries(data.bandThresholds ?? {})) {
    if (!isValidOreValues(values)) continue;
    const name = data.qualityBands?.[rawKey]?.name ?? rawKey;
    const key = oreKey(name === "RawIce" ? "ice" : name);
    if (ores.has(key)) continue;
    ores.set(key, {
      key,
      name: key === "ice" ? "Ice" : name,
      values,
    });
  }
  if (ores.size === 0) throw new Error("Dumper's Repo had no band tables");
  return {
    ores: sortOres(ores.values()),
    provider: "dumpers-repo",
    gameVersion: data._extracted ? `extracted ${data._extracted.slice(0, 10)}` : null,
  };
}

function payload(
  state: {
    ores: OreQualityEntry[];
    provider: OreQualityPayload["provider"];
    gameVersion: string | null;
  },
  source: OreQualityPayload["source"],
  fetchedAt: number | null,
  statusMessage: string,
): OreQualityPayload {
  return {
    ores: state.ores,
    bands: [...QUALITY_BANDS],
    source,
    provider: state.provider,
    gameVersion: state.gameVersion,
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    attribution: ORE_QUALITY_ATTRIBUTION,
    count: state.ores.length,
  };
}

function providerLabel(provider: OreQualityPayload["provider"]): string {
  if (provider === "scmdb") return "SCMDB";
  if (provider === "dumpers-repo") return "Dumper's Repo";
  return "bundled snapshot";
}

/** Server-side ore quality tables: live (cached in memory) with bundled fallback. */
export async function getOreQuality(): Promise<OreQualityPayload> {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return payload(
      memoryCache,
      "cached",
      memoryCache.fetchedAt,
      `Cached ${providerLabel(memoryCache.provider)} quality tables (${memoryCache.ores.length} ores${memoryCache.gameVersion ? `, ${memoryCache.gameVersion}` : ""}).`,
    );
  }

  const errors: string[] = [];
  for (const load of [loadFromScmdb, loadFromDumpers]) {
    try {
      const loaded = await load();
      memoryCache = { ...loaded, fetchedAt: now };
      return payload(
        memoryCache,
        "live",
        now,
        `Live from ${providerLabel(loaded.provider)} (${loaded.ores.length} ores${loaded.gameVersion ? `, ${loaded.gameVersion}` : ""}).`,
      );
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "fetch error");
    }
  }

  if (memoryCache) {
    return payload(
      memoryCache,
      "cached",
      memoryCache.fetchedAt,
      `Quality sources unavailable (${errors.join("; ")}); serving last successful cache.`,
    );
  }
  return payload(
    {
      ores: FALLBACK_ORE_QUALITY,
      provider: "bundled",
      gameVersion: FALLBACK_ORE_QUALITY_VERSION,
    },
    "fallback",
    null,
    `Quality sources unavailable (${errors.join("; ")}); serving bundled snapshot (${FALLBACK_ORE_QUALITY_VERSION}, extracted ${FALLBACK_ORE_QUALITY_EXTRACTED.slice(0, 10)}).`,
  );
}
