import type { Blueprint } from "./blueprint-types";
import type { InventoryRow } from "./inventory";
import { baseMaterialName } from "./material-form";
import type { StockCategory } from "./stock-types";

function sortedUnique(names: Iterable<string>): string[] {
  const seen = new Map<string, string>();
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Lootable items: what Wikelo-style turn-ins ask for that is not a mineable or
 * craftable material (armour pieces, weapons, creature drops, scrip, medals).
 */
export function lootItemNames(
  recipes: Blueprint[],
  materialNames: string[],
): string[] {
  const materials = new Set(
    materialNames.map((name) => baseMaterialName(name).toLowerCase()),
  );
  const loot: string[] = [];
  for (const recipe of recipes) {
    if (recipe.kind !== "wikelo") continue;
    for (const material of recipe.materials) {
      const name = material.material_name.trim();
      if (name && !materials.has(baseMaterialName(name).toLowerCase())) {
        loot.push(name);
      }
    }
  }
  return sortedUnique(loot);
}

/** Craftable items: the output of every crafting blueprint. */
export function craftedItemNames(recipes: Blueprint[]): string[] {
  return sortedUnique(
    recipes.filter((recipe) => recipe.kind === "blueprint").map((r) => r.name),
  );
}

export type StorageItem = { name: string; kind: StockCategory };

/** Row key for an item: materials collapse their ore/raw/refined forms to one name. */
export function itemKey(name: string, kind: StockCategory): string {
  return (kind === "material" ? baseMaterialName(name) : name.trim()).toLowerCase();
}

/** Display name matching `itemKey`. */
export function itemDisplayName(name: string, kind: StockCategory): string {
  return kind === "material" ? baseMaterialName(name) : name.trim();
}

/** In-storage and used-in-crafts totals for each item, keyed by `itemKey`. */
export function stockTotals(
  items: StorageItem[],
  inventory: InventoryRow[],
): Map<string, { available: number; used: number }> {
  const totals = new Map<string, { available: number; used: number }>();
  for (const item of items) totals.set(itemKey(item.name, item.kind), { available: 0, used: 0 });
  for (const row of inventory) {
    const entry =
      totals.get(baseMaterialName(row.material_name).toLowerCase()) ??
      totals.get(row.material_name.trim().toLowerCase());
    if (!entry) continue;
    entry.available += row.available_quantity;
    entry.used += row.used_quantity;
  }
  return totals;
}

/** Items with something in storage; the Storage page lists only these by default. */
export function inStockItems(items: StorageItem[], inventory: InventoryRow[]): StorageItem[] {
  const totals = stockTotals(items, inventory);
  return items.filter((item) => (totals.get(itemKey(item.name, item.kind))?.available ?? 0) > 0);
}