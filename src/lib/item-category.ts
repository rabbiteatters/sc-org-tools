import { isGemName } from "./material-form";

export type ItemCategory = { group: string; sub: string | null };

/** "All" is null; a group is "Weapons"; a sub-category is "Weapons/Pistols". */
export type CategoryKey = string | null;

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
  selected: CategoryKey,
): boolean {
  if (!selected) return true;
  const key = categoryKey(categorizeItem(name, kind));
  return key === selected || key.startsWith(`${selected}/`);
}

function orderIndex(order: string[] | undefined, label: string): number {
  const index = order?.indexOf(label) ?? -1;
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
}

/** Category tree with item counts; empty groups are omitted. */
export function buildCategoryTree(items: { name: string; kind: ItemKind }[]): CategoryNode[] {
  const groups = new Map<string, { count: number; subs: Map<string, number> }>();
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
