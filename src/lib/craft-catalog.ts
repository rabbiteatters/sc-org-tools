import type { Blueprint, BlueprintMaterial } from "./blueprint-types";
import { FALLBACK_CRAFT_RECIPES } from "./craft-catalog-fallback";
import type { CraftCatalogPayload } from "./craft-catalog-types";
import { listLocalBlueprints } from "./blueprints";

const SCW_BLUEPRINTS_URL = "https://api.star-citizen.wiki/api/blueprints";
const SCW_WIKELO_URL =
  "https://api.star-citizen.wiki/api/missions?filter[mission_giver]=Wikelo";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;
const BLUEPRINT_PAGE_SIZE = 100;
/** Cap live blueprint pages so first load stays snappy; remaining stay searchable via API refresh later. */
const MAX_BLUEPRINT_PAGES = 8;

type ScwIngredient = {
  name?: string;
  quantity_scu?: number | null;
  quantity?: number | null;
};

type ScwBlueprint = {
  uuid?: string;
  output_name?: string;
  craft_time_label?: string | null;
  game_version?: string | null;
  ingredients?: ScwIngredient[];
  output?: { type_label?: string | null; name?: string | null };
  web_url?: string | null;
};

type ScwHaulingLine = {
  name?: string;
  min_amount?: number | null;
  max_amount?: number | null;
};

type ScwMission = {
  uuid?: string;
  title?: string;
  description?: string | null;
  mission_type?: string | null;
  hauling_summary?: ScwHaulingLine[] | null;
  reward_items?: { name?: string; amount?: number | null }[] | null;
  game_version?: string | null;
  web_url?: string | null;
  link?: string | null;
};

type CacheState = {
  recipes: Blueprint[];
  fetchedAt: number;
  blueprintCount: number;
  wikeloCount: number;
};

let memoryCache: CacheState | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function materialId(blueprintId: string, name: string, index: number): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${blueprintId}:${index}:${slug || "mat"}`;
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

function haulingQuantity(line: ScwHaulingLine): number | null {
  if (
    typeof line.max_amount === "number" &&
    Number.isFinite(line.max_amount) &&
    line.max_amount > 0
  ) {
    return line.max_amount;
  }
  if (
    typeof line.min_amount === "number" &&
    Number.isFinite(line.min_amount) &&
    line.min_amount > 0
  ) {
    return line.min_amount;
  }
  return null;
}

function isUsableTitle(title: string): boolean {
  const upper = title.toUpperCase();
  if (!title) return false;
  if (upper.includes("UNINITIALIZED")) return false;
  if (upper.includes("DO_NOT_USE")) return false;
  if (title.includes("<=") || title.includes("=>")) return false;
  return true;
}

function mapBlueprint(item: ScwBlueprint): Blueprint | null {
  const uuid = String(item.uuid ?? "").trim();
  const name = String(item.output_name ?? item.output?.name ?? "").trim();
  if (!uuid || !isUsableTitle(name)) return null;
  const materials: BlueprintMaterial[] = [];
  for (const [index, ingredient] of (item.ingredients ?? []).entries()) {
    const materialName = String(ingredient.name ?? "").trim();
    const qty = ingredientQuantity(ingredient);
    if (!materialName || qty == null) continue;
    const blueprintId = `scw-bp-${uuid}`;
    materials.push({
      id: materialId(blueprintId, materialName, index),
      blueprint_id: blueprintId,
      material_name: materialName,
      quantity_per_craft: qty,
    });
  }
  if (materials.length === 0) return null;
  const typeLabel = item.output?.type_label?.trim();
  const craftTime = item.craft_time_label?.trim();
  const version = item.game_version?.trim();
  const description = [
    typeLabel ? `Crafts ${typeLabel}` : null,
    craftTime ? `Craft time ${craftTime}` : null,
    version ? `Game data ${version}` : null,
    "Source: Star Citizen Wiki /api/blueprints",
  ]
    .filter(Boolean)
    .join(" · ");
  const stamp = nowIso();
  return {
    id: `scw-bp-${uuid}`,
    name,
    kind: "blueprint",
    description,
    is_seed: false,
    created_at: stamp,
    updated_at: stamp,
    materials,
  };
}

function mapWikelo(mission: ScwMission): Blueprint | null {
  const uuid = String(mission.uuid ?? "").trim();
  const title = String(mission.title ?? "").trim();
  if (!uuid || !isUsableTitle(title)) return null;
  const blueprintId = `scw-wk-${uuid}`;
  const materials: BlueprintMaterial[] = [];
  for (const [index, line] of (mission.hauling_summary ?? []).entries()) {
    const materialName = String(line.name ?? "").trim();
    const qty = haulingQuantity(line);
    if (!materialName || qty == null) continue;
    materials.push({
      id: materialId(blueprintId, materialName, index),
      blueprint_id: blueprintId,
      material_name: materialName,
      quantity_per_craft: qty,
    });
  }
  if (materials.length === 0) return null;
  const rewards = (mission.reward_items ?? [])
    .map((item) => item.name?.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join(", ");
  const description = [
    mission.mission_type?.trim() || "Wikelo mission",
    rewards ? `Rewards: ${rewards}` : null,
    mission.game_version ? `Game data ${mission.game_version}` : null,
    "Source: Star Citizen Wiki /api/missions (mission_giver=Wikelo)",
  ]
    .filter(Boolean)
    .join(" · ");
  const stamp = nowIso();
  return {
    id: blueprintId,
    name: title,
    kind: "wikelo",
    description,
    is_seed: false,
    created_at: stamp,
    updated_at: stamp,
    materials,
  };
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

async function fetchAllWikelo(): Promise<Blueprint[]> {
  const first = await fetchJson<{
    data?: ScwMission[];
    meta?: { last_page?: number; total?: number };
    links?: { next?: string | null };
  }>(`${SCW_WIKELO_URL}&page[size]=100&page[number]=1`);
  const pages = Math.max(1, first.meta?.last_page ?? 1);
  const missions = [...(first.data ?? [])];
  for (let page = 2; page <= pages; page += 1) {
    const next = await fetchJson<{ data?: ScwMission[] }>(
      `${SCW_WIKELO_URL}&page[size]=100&page[number]=${page}`,
    );
    missions.push(...(next.data ?? []));
  }
  return missions
    .map(mapWikelo)
    .filter((recipe): recipe is Blueprint => recipe !== null);
}

async function fetchBlueprintPages(): Promise<Blueprint[]> {
  const first = await fetchJson<{
    data?: ScwBlueprint[];
    meta?: { last_page?: number; total?: number };
  }>(`${SCW_BLUEPRINTS_URL}?page[size]=${BLUEPRINT_PAGE_SIZE}&page[number]=1`);
  const lastPage = Math.max(1, first.meta?.last_page ?? 1);
  const pagesToFetch = Math.min(lastPage, MAX_BLUEPRINT_PAGES);
  const blueprints = [...(first.data ?? [])];
  const pending: Promise<ScwBlueprint[]>[] = [];
  for (let page = 2; page <= pagesToFetch; page += 1) {
    pending.push(
      fetchJson<{ data?: ScwBlueprint[] }>(
        `${SCW_BLUEPRINTS_URL}?page[size]=${BLUEPRINT_PAGE_SIZE}&page[number]=${page}`,
      ).then((body) => body.data ?? []),
    );
  }
  const rest = await Promise.all(pending);
  for (const chunk of rest) blueprints.push(...chunk);
  return blueprints
    .map(mapBlueprint)
    .filter((recipe): recipe is Blueprint => recipe !== null);
}

function sortRecipes(recipes: Blueprint[]): Blueprint[] {
  return [...recipes].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "wikelo" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function mergeWithLocal(
  apiRecipes: Blueprint[],
  local: Blueprint[],
): Blueprint[] {
  const apiIds = new Set(apiRecipes.map((recipe) => recipe.id));
  const customs = local.filter(
    (recipe) => !recipe.is_seed && !apiIds.has(recipe.id),
  );
  return sortRecipes([...apiRecipes, ...customs]);
}

function payloadFrom(
  recipes: Blueprint[],
  source: CraftCatalogPayload["source"],
  fetchedAt: number | null,
  statusMessage: string,
  blueprintCount: number,
  wikeloCount: number,
  localCount: number,
): CraftCatalogPayload {
  return {
    recipes,
    source,
    providers: {
      blueprints: "star-citizen-wiki",
      wikelo: "star-citizen-wiki",
    },
    fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
    statusMessage,
    counts: {
      blueprints: blueprintCount,
      wikelo: wikeloCount,
      local: localCount,
      total: recipes.length,
    },
  };
}

async function fetchLiveCatalog(
  local: Blueprint[],
): Promise<Omit<CacheState, "fetchedAt"> & { fetchedAt: number }> {
  const [blueprints, wikelo] = await Promise.all([
    fetchBlueprintPages(),
    fetchAllWikelo(),
  ]);
  if (blueprints.length === 0 && wikelo.length === 0) {
    throw new Error("Star Citizen Wiki returned no craft recipes");
  }
  const apiRecipes = [...wikelo, ...blueprints];
  const recipes = mergeWithLocal(apiRecipes, local);
  return {
    recipes,
    fetchedAt: Date.now(),
    blueprintCount: blueprints.length,
    wikeloCount: wikelo.length,
  };
}

/** Merged craft catalog: SC Wiki blueprints + Wikelo + local customs. */
export async function getCraftCatalog(): Promise<CraftCatalogPayload> {
  const local = await listLocalBlueprints();
  const localCustoms = local.filter((recipe) => !recipe.is_seed);
  const now = Date.now();

  if (memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    const recipes = mergeWithLocal(
      memoryCache.recipes.filter((recipe) => recipe.id.startsWith("scw-")),
      local,
    );
    return payloadFrom(
      recipes,
      "cached",
      memoryCache.fetchedAt,
      `Cached Star Citizen Wiki catalog (${memoryCache.wikeloCount} Wikelo, ${memoryCache.blueprintCount} blueprints) + ${localCustoms.length} local.`,
      memoryCache.blueprintCount,
      memoryCache.wikeloCount,
      localCustoms.length,
    );
  }

  try {
    const live = await fetchLiveCatalog(local);
    memoryCache = live;
    return payloadFrom(
      live.recipes,
      "live",
      live.fetchedAt,
      `Live from Star Citizen Wiki (${live.wikeloCount} Wikelo, ${live.blueprintCount} blueprints` +
        (live.blueprintCount >= MAX_BLUEPRINT_PAGES * BLUEPRINT_PAGE_SIZE
          ? `, first ${MAX_BLUEPRINT_PAGES} blueprint pages`
          : "") +
        `) + ${localCustoms.length} local.`,
      live.blueprintCount,
      live.wikeloCount,
      localCustoms.length,
    );
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown catalog fetch error";
    if (memoryCache) {
      const recipes = mergeWithLocal(
        memoryCache.recipes.filter((recipe) => recipe.id.startsWith("scw-")),
        local,
      );
      return payloadFrom(
        recipes,
        "cached",
        memoryCache.fetchedAt,
        `Wiki unavailable (${reason}); serving last successful cache.`,
        memoryCache.blueprintCount,
        memoryCache.wikeloCount,
        localCustoms.length,
      );
    }
    const fallback = mergeWithLocal(FALLBACK_CRAFT_RECIPES, local);
    const fallbackBp = FALLBACK_CRAFT_RECIPES.filter(
      (r) => r.kind === "blueprint",
    ).length;
    const fallbackWk = FALLBACK_CRAFT_RECIPES.filter(
      (r) => r.kind === "wikelo",
    ).length;
    return payloadFrom(
      fallback,
      "fallback",
      null,
      `Wiki unavailable (${reason}); serving bundled seed fallback + local customs.`,
      fallbackBp,
      fallbackWk,
      localCustoms.length,
    );
  }
}

export async function findCatalogRecipe(
  id: string,
): Promise<Blueprint | null> {
  const catalog = await getCraftCatalog();
  const fromCatalog = catalog.recipes.find((recipe) => recipe.id === id);
  if (fromCatalog) return fromCatalog;
  const local = await listLocalBlueprints();
  return local.find((recipe) => recipe.id === id) ?? null;
}

export { SCW_BLUEPRINTS_URL, SCW_WIKELO_URL, MAX_BLUEPRINT_PAGES };
