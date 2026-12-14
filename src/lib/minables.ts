import {
  classifyMaterialForm,
  materialTypeForForm,
  FORM_ORDER,
} from "./material-form";
import { classifyMaterialRarity, RARITY_ORDER } from "./material-rarity";
import { FALLBACK_MINABLES } from "./minables-fallback";
import { getRefineryBonuses } from "./refinery-bonuses-live";
import type {
  MinableMaterial,
  MinablesPayload,
  MinablesSource,
} from "./minable-types";

const UEX_COMMODITIES_URL = "https://api.uexcorp.uk/2.0/commodities";
const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 45_000;

type UexCommodity = {
  id?: number;
  name?: string;
  code?: string | null;
  kind?: string | null;
  is_extractable?: number;
  is_mineral?: number;
  is_raw?: number;
  is_pure?: number;
  is_inert?: number;
  is_available?: number;
  is_visible?: number;
  price_sell?: number | null;
};

type CacheState = {
  materials: MinableMaterial[];
  fetchedAt: number;
};

let memoryCache: CacheState | null = null;

function categoryFor(item: UexCommodity): string {
  if (item.is_inert === 1) return "Inert";
  if (item.kind && item.kind.trim()) return item.kind.trim();
  if (item.is_mineral === 1) return "Mineral";
  return "Commodity";
}

function mapCommodity(item: UexCommodity): MinableMaterial | null {
  const name = String(item.name ?? "").trim();
  if (!name) return null;
  const category = categoryFor(item);
  const isRaw = item.is_raw === 1;
  const isPure = item.is_pure === 1;
  const form = classifyMaterialForm({ name, isRaw, isPure });
  const rarity = classifyMaterialRarity(name);
  const code = item.code ? String(item.code) : null;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const id = `${(code ?? name).toLowerCase()}-${form}-${slug}`;
  return {
    id,
    name,
    code,
    category,
    isRaw,
    isPure,
    form,
    rarity,
    materialType: materialTypeForForm(form, category),
    priceSell:
      form === "refined" && Number(item.price_sell) > 0 ? Number(item.price_sell) : null,
  };
}

function sortMaterials(materials: MinableMaterial[]): MinableMaterial[] {
  return [...materials].sort((a, b) => {
    const formOrder =
      FORM_ORDER.indexOf(a.form) - FORM_ORDER.indexOf(b.form);
    if (formOrder !== 0) return formOrder;
    const rarityOrder =
      RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity);
    if (rarityOrder !== 0) return rarityOrder;
    const cat = a.category.localeCompare(b.category);
    if (cat !== 0) return cat;
    return a.name.localeCompare(b.name);
  });
}

function payload(
  materials: MinableMaterial[],
  source: MinablesSource,
  fetchedAt: number | null,
  statusMessage: string,
): MinablesPayload {
  const sorted = sortMaterials(materials);
  return {
    materials: sorted,
    source,
    provider: "uex",
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    count: sorted.length,
  };
}

async function fetchFromUex(): Promise<MinableMaterial[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(UEX_COMMODITIES_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) {
      throw new Error(`UEX HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      status?: string;
      data?: UexCommodity[];
    };
    if (body.status !== "ok" || !Array.isArray(body.data)) {
      throw new Error("UEX response missing commodity data");
    }
    const mapped = body.data
      .filter((item) => item.is_extractable === 1)
      .map(mapCommodity)
      .filter((item): item is MinableMaterial => item !== null);
    if (mapped.length === 0) {
      throw new Error("UEX returned no extractable commodities");
    }
    return mapped;
  } finally {
    clearTimeout(timer);
  }
}

/** Server-side minables list with in-memory cache and static fallback, plus UEX refinery bonuses. */
export async function getMinables(): Promise<MinablesPayload> {
  const [list, refineryBonuses] = await Promise.all([getMaterials(), getRefineryBonuses()]);
  return { ...list, refineryBonuses };
}

async function getMaterials(): Promise<MinablesPayload> {
  const now = Date.now();
  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return payload(
      memoryCache.materials,
      "cached",
      memoryCache.fetchedAt,
      `Cached UEX extractables (${memoryCache.materials.length}).`,
    );
  }

  try {
    const materials = await fetchFromUex();
    memoryCache = { materials, fetchedAt: now };
    return payload(
      materials,
      "live",
      now,
      `Live from UEX /commodities (${materials.length} extractable).`,
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown UEX fetch error";
    if (memoryCache) {
      return payload(
        memoryCache.materials,
        "cached",
        memoryCache.fetchedAt,
        `UEX unavailable (${reason}); serving last successful cache.`,
      );
    }
    return payload(
      FALLBACK_MINABLES,
      "fallback",
      null,
      `UEX unavailable (${reason}); serving bundled fallback list.`,
    );
  }
}

export { UEX_COMMODITIES_URL };
