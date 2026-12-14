import { isGemName } from "./material-form";

export type ItemCategory = { group: string; sub: string | null };

/** A group is "Weapons"; a sub-category is "Weapons/Pistols". */
export type CategoryKey = string;

/** Selected group and sub-category keys; empty means every item. */
export type CategorySelection = readonly CategoryKey[];

export const NO_CATEGORIES: CategorySelection = [];

export type CategoryNode = {
  key: string;
  label: string;
  count: number;
  children: CategoryNode[];
};

export type ItemKind = "material" | "loot" | "crafted";

const OTHER_MATERIALS = new Set([
  "inert materials",
  "pressurized ice",
  "ice",
  "potassium",
  "yormandi eye",
]);

const GROUP_ORDER = [
  "Armor",
  "Weapons",
  "Ship components",
  "Materials",
  "Creature & flora",
  "Currency & medals",
  "Consumables",
  "Salvage & data",
  "Other",
];

const SUB_ORDER: Record<string, string[]> = {
  Weapons: [
    "Pistols",
    "SMGs",
    "Rifles",
    "Sniper rifles",
    "Shotguns",
    "LMGs & HMGs",
    "Launchers",
    "Magazines & batteries",
  ],
  Armor: [
    "Helmets",
    "Torso",
    "Arms",
    "Legs",
    "Undersuits",
    "Backpacks",
    "Full suits",
    "Clothing",
    "Other armor",
  ],
  "Ship components": ["Ship weapons", "Ore pods", "Tractor beams", "Coolers & systems"],
  Materials: ["Ore", "Gems", "Other"],
};

function materialCategory(name: string): ItemCategory {
  const lower = name.trim().toLowerCase();
  if (isGemName(name)) return { group: "Materials", sub: "Gems" };
  if (OTHER_MATERIALS.has(lower)) return { group: "Materials", sub: "Other" };
  return { group: "Materials", sub: "Ore" };
}

/** Derives an in-game style category from an item name; item types are not in the data. */
export function categorizeItem(name: string, kind: ItemKind): ItemCategory {
  if (kind === "material") return materialCategory(name);
  const n = name.trim().toLowerCase();

  if (/\((\d+) ?cap\)|\bmagazine\b|\bbattery\b|\bammo\b(?! carrier)/.test(n)) {
    return { group: "Weapons", sub: "Magazines & batteries" };
  }
  if (/scrip|favor|medal|marker|badge/.test(n)) return { group: "Currency & medals", sub: null };
  if (/smoothie|ice cream|\bwater\b/.test(n)) return { group: "Consumables", sub: null };
  if (/fang|horn|pearl|\begg\b|tongue|fungus|\beye\b/.test(n)) {
    return { group: "Creature & flora", sub: null };
  }
  if (/artifact|metamaterial|vanduul|secure drive|comp-board|cartograph/.test(n)) {
    return { group: "Salvage & data", sub: null };
  }

  if (/undersuit/.test(n)) return { group: "Armor", sub: "Undersuits" };
  if (/backpack|ammo carrier/.test(n)) return { group: "Armor", sub: "Backpacks" };
  if (/\bhelmet\b/.test(n)) return { group: "Armor", sub: "Helmets" };
  if (/\barms\b/.test(n)) return { group: "Armor", sub: "Arms" };
  if (/\blegs\b/.test(n)) return { group: "Armor", sub: "Legs" };
  if (/\bcore\b/.test(n)) return { group: "Armor", sub: "Torso" };
  if (/\bsuit\b/.test(n)) return { group: "Armor", sub: "Full suits" };
  if (/\barmor\b/.test(n)) return { group: "Armor", sub: "Other armor" };
  if (/jacket|shirt|trousers|shoes|waistcoat/.test(n)) return { group: "Armor", sub: "Clothing" };

  if (/tractor beam/.test(n)) return { group: "Ship components", sub: "Tractor beams" };
  if (/ore pod/.test(n)) return { group: "Ship components", sub: "Ore pods" };
  if (/sniper/.test(n)) return { group: "Weapons", sub: "Sniper rifles" };
  if (/\bsmg\b/.test(n)) return { group: "Weapons", sub: "SMGs" };
  if (/\bshotgun\b/.test(n)) return { group: "Weapons", sub: "Shotguns" };
  if (/\blmg\b|\bhmg\b/.test(n)) return { group: "Weapons", sub: "LMGs & HMGs" };
  if (/pistol/.test(n)) return { group: "Weapons", sub: "Pistols" };
  if (/launcher/.test(n)) return { group: "Weapons", sub: "Launchers" };
  if (/rifle/.test(n) && !/repeater/.test(n)) return { group: "Weapons", sub: "Rifles" };
  if (/cannon|repeater|gatling|scattergun|mass driver/.test(n)) {
    return { group: "Ship components", sub: "Ship weapons" };
  }
  if (kind === "crafted" && (!/\s/.test(n) || /-star( ex| sl| xl)?$/.test(n))) {
    return { group: "Ship components", sub: "Coolers & systems" };
  }
  return { group: "Other", sub: null };
}

export function categoryKey(category: ItemCategory): string {
  return category.sub ? `${category.group}/${category.sub}` : category.group;
}

export function matchesCategory(
  name: string,
  kind: ItemKind,
  selected: CategorySelection,
): boolean {
  if (selected.length === 0) return true;
  const key = categoryKey(categorizeItem(name, kind));
  return selected.some((s) => key === s || key.startsWith(`${s}/`));
}

/** True when a selection is non-empty and confined to the Materials group. */
export function isMaterialsOnly(selected: CategorySelection): boolean {
  return selected.length > 0 && selected.every((key) => key === "Materials" || key.startsWith("Materials/"));
}

/** Toggles a whole group: selecting it replaces any of its sub-category picks. */
export function toggleGroup(selected: CategorySelection, node: CategoryNode): CategoryKey[] {
  if (selected.includes(node.key)) return selected.filter((key) => key !== node.key);
  const subs = new Set(node.children.map((child) => child.key));
  return [...selected.filter((key) => !subs.has(key)), node.key];
}

/** Toggles one sub-category; picking every sub-category collapses to the whole group. */
export function toggleSub(
  selected: CategorySelection,
  node: CategoryNode,
  subKey: CategoryKey,
): CategoryKey[] {
  const subKeys = node.children.map((child) => child.key);
  const rest = selected.filter((key) => key !== node.key && !subKeys.includes(key));
  const current = selected.includes(node.key)
    ? new Set(subKeys)
    : new Set(subKeys.filter((key) => selected.includes(key)));
  if (current.has(subKey)) current.delete(subKey);
  else current.add(subKey);
  if (current.size === 0) return rest;
  if (current.size === subKeys.length) return [...rest, node.key];
  return [...rest, ...subKeys.filter((key) => current.has(key))];
}

function orderIndex(order: string[] | undefined, label: string): number {
  const index = order?.indexOf(label) ?? -1;
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
}

/**
 * Category tree with item counts; empty groups are omitted unless a key in
 * `keep` selects them, so a selection never loses its chip.
 */
export function buildCategoryTree(
  items: { name: string; kind: ItemKind }[],
  keep: CategorySelection = NO_CATEGORIES,
): CategoryNode[] {
  const groups = new Map<string, { count: number; subs: Map<string, number> }>();
  for (const key of keep) {
    const [group, sub] = key.split("/");
    const entry = groups.get(group) ?? { count: 0, subs: new Map() };
    if (sub && !entry.subs.has(sub)) entry.subs.set(sub, 0);
    groups.set(group, entry);
  }
  for (const { name, kind } of items) {
    const { group, sub } = categorizeItem(name, kind);
    const entry = groups.get(group) ?? { count: 0, subs: new Map() };
    entry.count += 1;
    if (sub) entry.subs.set(sub, (entry.subs.get(sub) ?? 0) + 1);
    groups.set(group, entry);
  }
  return [...groups.entries()]
    .sort(
      ([a], [b]) =>
        orderIndex(GROUP_ORDER, a) - orderIndex(GROUP_ORDER, b) || a.localeCompare(b),
    )
    .map(([group, entry]) => ({
      key: group,
      label: group,
      count: entry.count,
      children: [...entry.subs.entries()]
        .sort(
          ([a], [b]) =>
            orderIndex(SUB_ORDER[group], a) - orderIndex(SUB_ORDER[group], b) ||
            a.localeCompare(b),
        )
        .map(([sub, count]) => ({
          key: `${group}/${sub}`,
          label: sub,
          count,
          children: [],
        })),
    }));
}
