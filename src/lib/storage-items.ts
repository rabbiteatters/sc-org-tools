import type { Blueprint } from "./blueprint-types";
import { baseMaterialName } from "./material-form";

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
