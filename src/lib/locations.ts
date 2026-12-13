import { buildLocationOptions } from "./location-groups";
import { FALLBACK_LOCATIONS } from "./locations-fallback";
import type {
  LocationOption,
  LocationsPayload,
  LocationsSource,
  RawLocation,
} from "./location-types";

/** Same curated UEX terminals + scunpacked coords dataset the hauling companion uses. */
export const LOCATIONS_URL =
  "https://cdn.jsdelivr.net/gh/AquatikJustice/SuperCargo@main/data/uex/locations.json";

const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;

type CacheState = {
  locations: LocationOption[];
  fetchedAt: number;
};

let memoryCache: CacheState | null = null;

function payload(
  locations: LocationOption[],
  source: LocationsSource,
  fetchedAt: number | null,
  statusMessage: string,
): LocationsPayload {
  return {
    locations,
    source,
    provider: "uex",
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    count: locations.length,
  };
}

async function fetchFromFeed(): Promise<LocationOption[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(LOCATIONS_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) {
      throw new Error(`Locations HTTP ${response.status}`);
    }
    const body = (await response.json()) as { locations?: RawLocation[] };
    if (!Array.isArray(body.locations)) {
      throw new Error("Locations response missing locations array");
    }
    const options = buildLocationOptions(body.locations);
    if (options.length === 0) {
      throw new Error("Locations feed returned no entries");
    }
    return options;
  } finally {
    clearTimeout(timer);
  }
}

/** Server-side location list with in-memory cache and static fallback. */
export async function getLocations(): Promise<LocationsPayload> {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return payload(
      memoryCache.locations,
      "cached",
      memoryCache.fetchedAt,
      `Cached locations (${memoryCache.locations.length}).`,
    );
  }

  try {
    const locations = await fetchFromFeed();
    memoryCache = { locations, fetchedAt: now };
    return payload(
      locations,
      "live",
      now,
      `Live from SuperCargo/UEX locations (${locations.length}).`,
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown locations fetch error";
    if (memoryCache) {
      return payload(
        memoryCache.locations,
        "cached",
        memoryCache.fetchedAt,
        `Locations feed unavailable (${reason}); serving last successful cache.`,
      );
    }
    return payload(
      buildLocationOptions(FALLBACK_LOCATIONS),
      "fallback",
      null,
      `Locations feed unavailable (${reason}); serving bundled fallback list.`,
    );
  }
}
