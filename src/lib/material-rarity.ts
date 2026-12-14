/**
 * Star Citizen mining rarity tiers.
 *
 * UEX /commodities has no rarity field, so we map by commodity base name using
 * community mining references (STARVEIN / VerseBase-style Common→Legendary).
 */

import { baseMaterialName, withoutPure } from "./material-form";

export type MaterialRarity =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "unknown";

export const RARITY_ORDER: MaterialRarity[] = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "unknown",
];

/** Base-name → rarity (case-insensitive). Ore/Raw/Pure variants share the base. */
const RARITY_BY_BASE: Record<string, MaterialRarity> = {
  // Common
  aluminum: "common",
  aluminium: "common",
  bexalite: "common",
  copper: "common",
  hephaestanite: "common",
  ice: "common",
  iron: "common",
  quartz: "common",
  silicon: "common",
  tin: "common",
  // Uncommon
  agricium: "uncommon",
  aslarite: "uncommon",
  carinite: "uncommon",
  laranite: "uncommon",
  titanium: "uncommon",
  torite: "uncommon",
  tungsten: "uncommon",
  // Rare
  aphorite: "rare",
  beradom: "rare",
  beryl: "rare",
  borase: "rare",
  corundum: "rare",
  dolivine: "rare",
  glacosite: "rare",
  gold: "rare",
  taranite: "rare",
  diamond: "rare",
  // Epic
  feynmaline: "epic",
  hadanite: "epic",
  lindinium: "epic",
  ouratite: "epic",
  riccite: "epic",
  sadaryx: "epic",
  // Legendary
  jaclium: "legendary",
  janalite: "legendary",
  quantainium: "legendary",
  saldynium: "legendary",
  savrilium: "legendary",
  stileron: "legendary",
};

export function rarityLabel(rarity: MaterialRarity): string {
  if (rarity === "unknown") return "Unknown";
  return rarity.charAt(0).toUpperCase() + rarity.slice(1);
}

/**
 * Search match for a material: every whitespace-separated word must be in the
 * name, or (3+ letters) start the rarity label, so "legendary" or "epic gold" work.
 */
export function matchesMaterialQuery(
  name: string,
  rarity: MaterialRarity,
  query: string,
): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const lowerName = name.toLowerCase();
  const label = rarityLabel(rarity).toLowerCase();
  return words.every(
    (word) => lowerName.includes(word) || (word.length >= 3 && label.startsWith(word)),
  );
}

export function classifyMaterialRarity(name: string): MaterialRarity {
  const base = baseMaterialName(name).toLowerCase();
  if (!base) return "unknown";
  return RARITY_BY_BASE[base] ?? RARITY_BY_BASE[withoutPure(base)] ?? "unknown";
}

export function partitionByRarity<T>(
  items: T[],
  getRarity: (item: T) => MaterialRarity,
): Record<MaterialRarity, T[]> {
  const buckets = Object.fromEntries(
    RARITY_ORDER.map((r) => [r, [] as T[]]),
  ) as Record<MaterialRarity, T[]>;
  for (const item of items) {
    buckets[getRarity(item)].push(item);
  }
  return buckets;
}
