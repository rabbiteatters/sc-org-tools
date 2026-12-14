import type { Blueprint } from "./blueprint-types";

/** Fallback seeds spell this differently from the game data. */
const ALIASES: Record<string, string> = { quantanium: "Quantainium" };

/**
 * Distinct materials consumed by crafting blueprints. Wikelo missions list
 * loot items and gear rather than materials, so they are left out.
 */
export function craftMaterialNames(recipes: Blueprint[]): string[] {
  const names = new Map<string, string>();
  for (const recipe of recipes) {
    if (recipe.kind !== "blueprint") continue;
    for (const material of recipe.materials) {
      const raw = material.material_name.trim();
      if (!raw) continue;
      const name = ALIASES[raw.toLowerCase()] ?? raw;
      const key = name.toLowerCase();
      if (!names.has(key)) names.set(key, name);
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
