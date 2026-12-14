import {
  bonusesFromUex,
  SNAPSHOT_BONUSES,
  type RefineryBonuses,
  type UexYieldRow,
} from "./refinery-bonuses";

const UEX_YIELDS_URL = "https://api.uexcorp.uk/2.0/refineries_yields";
const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;

let cache: { bonuses: RefineryBonuses; fetchedAt: number } | null = null;

async function fetchFromUex(): Promise<RefineryBonuses> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(UEX_YIELDS_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error(`UEX HTTP ${response.status}`);
    const body = (await response.json()) as { status?: string; data?: UexYieldRow[] };
    if (body.status !== "ok" || !Array.isArray(body.data)) {
      throw new Error("UEX response missing refinery yields");
    }
    const table = bonusesFromUex(body.data);
    if (Object.keys(table).length === 0) throw new Error("UEX returned no refinery yields");
    return table;
  } finally {
    clearTimeout(timer);
  }
}

/** Station yield bonuses from UEX, cached for an hour; the bundled snapshot when UEX is unreachable. */
export async function getRefineryBonuses(): Promise<RefineryBonuses> {
  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) return cache.bonuses;
  try {
    const bonuses = await fetchFromUex();
    cache = { bonuses, fetchedAt: now };
    return bonuses;
  } catch {
    return cache?.bonuses ?? SNAPSHOT_BONUSES;
  }
}
