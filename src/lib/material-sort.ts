import { RARITY_ORDER, type MaterialRarity } from "@/lib/material-rarity";

export type SortKey = "name" | "rarity";
export type SortDir = "asc" | "desc";
export type MaterialSort = { key: SortKey; dir: SortDir };

export const DEFAULT_MATERIAL_SORT: MaterialSort = { key: "name", dir: "asc" };

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "rarity", label: "Rarity" },
];

export function sortDirLabel(key: SortKey, dir: SortDir): string {
  if (key === "name") return dir === "asc" ? "A to Z" : "Z to A";
  return dir === "asc" ? "Common first" : "Legendary first";
}

/**
 * Ordering shared by the Mining dock and the Mining storage list. Unknown
 * rarity always sorts last; equal rarities fall back to name A to Z.
 */
export function compareMaterials(
  a: { name: string; rarity: MaterialRarity },
  b: { name: string; rarity: MaterialRarity },
  { key, dir }: MaterialSort,
): number {
  const sign = dir === "asc" ? 1 : -1;
  const byName = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  if (key === "rarity") {
    if (a.rarity === "unknown" && b.rarity !== "unknown") return 1;
    if (b.rarity === "unknown" && a.rarity !== "unknown") return -1;
    const byRarity = RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity);
    return byRarity !== 0 ? sign * byRarity : byName;
  }
  return sign * byName;
}
