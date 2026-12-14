/**
 * A material is one thing with two states: unrefined (raw/ore) and refined.
 * Gems are not a third state; they are flagged separately with isGemName and
 * are unrefined or refined like everything else.
 */

export type MaterialForm = "raw" | "refined";

/**
 * UEX / game gemstones (FPS & ROC mining). Flagged for display only; a bare
 * gem name is refined even when UEX sets `is_raw=1`, and only an "(Ore)" or
 * "(Raw)" suffix makes a gem unrefined.
 */
export const GEM_NAMES = [
  "Aphorite",
  "Beradom",
  "Carinite",
  "Carinite (Pure)",
  "Caranite",
  "Caranite (Raw)",
  "Dolivine",
  "Feynmaline",
  "Glacosite",
  "Hadanite",
  "Jaclium",
  "Jaclium (Ore)",
  "Janalite",
  "Sadaryx",
  "Sadaryx (Raw)",
  "Saldynium (Ore)",
] as const;

/**
 * UEX extractables that are raw-only and omit "(Ore)" / "(Raw)" in the name,
 * and are not gems. Kept in sync with UEX `is_raw=1` commodities that fail
 * the name heuristic.
 */
export const RAW_ONLY_NAMES = ["Inert Materials"] as const;

const GEM_KEYS = new Set(GEM_NAMES.map((name) => name.trim().toLowerCase()));
const RAW_ONLY_KEYS = new Set(
  RAW_ONLY_NAMES.map((name) => name.trim().toLowerCase()),
);

/** Base gem codes / bare names — match Ore/Raw/Pure variants too. */
const GEM_BASE_KEYS = new Set(
  [
    "aphorite",
    "beradom",
    "carinite",
    "caranite",
    "dolivine",
    "feynmaline",
    "glacosite",
    "hadanite",
    "jaclium",
    "janalite",
    "sadaryx",
    "saldynium",
  ].map((n) => n.toLowerCase()),
);

const RAW_NAME_RE = /\(\s*(ore|raw)\s*\)/i;
const RAW_TYPE_RE = /\b(ore|raw|unrefined)\b/i;
const REFINED_TYPE_RE = /\b(refined|pure|processed)\b/i;

/**
 * Strip the "(Ore)" / "(Raw)" state suffix to get the material name. "(Pure)"
 * is not a state: "Carinite (Pure)" is its own material, separate from
 * "Carinite", so it keeps its suffix.
 */
export function baseMaterialName(name: string): string {
  return name
    .trim()
    .replace(/\s*\(\s*(ore|raw)\s*\)\s*$/i, "")
    .trim();
}

const PURE_SUFFIX_RE = /\s*\(\s*pure\s*\)\s*$/i;

export function isPureName(name: string): boolean {
  return PURE_SUFFIX_RE.test(name);
}

/** Name without a "(Pure)" suffix, for sharing a label or rarity with the plain material. */
export function withoutPure(name: string): string {
  return name.trim().replace(PURE_SUFFIX_RE, "").trim();
}

export function isGemName(name: string): boolean {
  const trimmed = name.trim().toLowerCase();
  if (GEM_KEYS.has(trimmed)) return true;
  return GEM_BASE_KEYS.has(withoutPure(baseMaterialName(name)).toLowerCase());
}

export function formLabel(form: MaterialForm): string {
  return form === "raw" ? "Unrefined" : "Refined";
}

/** Filter-tab label (Unrefined / Refined). */
export function formFilterLabel(form: MaterialForm): string {
  return formLabel(form);
}

/** Stored in mining_entries.material_type; "Raw" is kept so existing rows still match. */
function storedTypeLabel(form: MaterialForm): string {
  return form === "raw" ? "Raw" : "Refined";
}

export function materialTypeForForm(
  form: MaterialForm,
  category?: string | null,
): string {
  const cat = category?.trim();
  if (cat) return `${storedTypeLabel(form)} · ${cat}`;
  return storedTypeLabel(form);
}
/**
 * Classify a material as unrefined ("raw") or refined.
 *
 * Priority:
 * 1. "(Ore)" / "(Raw)" name suffix → unrefined (covers gems and UEX flag mismatches)
 * 2. Known gem names without that suffix → refined
 * 3. Explicit UEX `isRaw` flag → unrefined
 * 4. Known raw-only commodity names → unrefined
 * 5. Stored `materialType` keywords (Raw / Ore / Unrefined / Refined / Pure)
 * 6. Default: refined (matches UEX bare metal/mineral names used in craft recipes)
 */
export function classifyMaterialForm(input: {
  name: string;
  materialType?: string | null;
  isRaw?: boolean | null;
  isPure?: boolean | null;
}): MaterialForm {
  const name = input.name.trim();
  if (RAW_NAME_RE.test(name)) return "raw";
  if (isGemName(name)) return "refined";

  if (input.isRaw === true) return "raw";
  if (RAW_ONLY_KEYS.has(name.toLowerCase())) return "raw";

  const type = input.materialType?.trim() ?? "";
  if (type) {
    if (RAW_TYPE_RE.test(type) && !/^refined\b/i.test(type)) return "raw";
    if (REFINED_TYPE_RE.test(type)) return "refined";
  }
  return "refined";
}
export function partitionByForm<T>(
  items: T[],
  getForm: (item: T) => MaterialForm,
): { raw: T[]; refined: T[] } {
  const raw: T[] = [];
  const refined: T[] = [];
  for (const item of items) {
    (getForm(item) === "raw" ? raw : refined).push(item);
  }
  return { raw, refined };
}

export const FORM_ORDER: MaterialForm[] = ["raw", "refined"];

/** One material with its (up to two) states, keyed by base name. */
export type MaterialGroup<T> = {
  key: string;
  name: string;
  isGem: boolean;
  raw: T | null;
  refined: T | null;
};

/**
 * Collapse variants ("Quantainium", "Quantainium (Raw)", "Jaclium (Ore)") into
 * one group per material. When several items share a state, the first wins.
 */
export function groupByMaterial<T>(
  items: T[],
  getName: (item: T) => string,
  getForm: (item: T) => MaterialForm = (item) =>
    classifyMaterialForm({ name: getName(item) }),
): MaterialGroup<T>[] {
  const groups = new Map<string, MaterialGroup<T>>();
  for (const item of items) {
    const name = getName(item);
    const base = baseMaterialName(name);
    const key = base.toLowerCase();
    const group = groups.get(key) ?? {
      key,
      name: base,
      isGem: isGemName(base),
      raw: null,
      refined: null,
    };
    const form = getForm(item);
    if (group[form] == null) group[form] = item;
    groups.set(key, group);
  }
  return [...groups.values()];
}