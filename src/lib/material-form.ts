/** Raw / Refined / Gem classification for minables / inventory / summaries. */

export type MaterialForm = "raw" | "refined" | "gem";

/**
 * UEX / game gemstones (FPS & ROC mining). Kept as their own category —
 * not lumped into Raw metal/mineral ore even when `is_raw=1`.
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
const RAW_TYPE_RE = /\b(ore|raw)\b/i;
const REFINED_TYPE_RE = /\b(refined|pure|processed)\b/i;
const GEM_TYPE_RE = /\b(gem|gems|gemstone)\b/i;

/** Strip UEX form suffixes to get the commodity base name. */
export function baseMaterialName(name: string): string {
  return name
    .trim()
    .replace(/\s*\(\s*(ore|raw|pure)\s*\)\s*$/i, "")
    .trim();
}

export function isGemName(name: string): boolean {
  const trimmed = name.trim().toLowerCase();
  if (GEM_KEYS.has(trimmed)) return true;
  return GEM_BASE_KEYS.has(baseMaterialName(name).toLowerCase());
}

export function formLabel(form: MaterialForm): string {
  if (form === "raw") return "Raw";
  if (form === "gem") return "Gem";
  return "Refined";
}

/** Plural / filter-tab label (Raw / Refined / Gems). */
export function formFilterLabel(form: MaterialForm): string {
  if (form === "gem") return "Gems";
  return formLabel(form);
}

export function materialTypeForForm(
  form: MaterialForm,
  category?: string | null,
): string {
  const cat = category?.trim();
  if (cat) return `${formLabel(form)} · ${cat}`;
  return formLabel(form);
}

/**
 * Classify a material as raw, refined, or gem.
 *
 * Priority:
 * 1. Known gem names (and base-name variants) → gem
 * 2. Stored `materialType` with gem keywords → gem
 * 3. Explicit UEX flags when provided (`isRaw` / `isPure` — raw wins)
 * 4. Name suffixes like "(Ore)" / "(Raw)" (covers UEX flag mismatches)
 * 5. Known raw-only commodity names (non-gem)
 * 6. Stored `materialType` keywords (Raw / Ore / Refined / Pure)
 * 7. Default: refined (matches UEX bare metal/mineral names used in craft recipes)
 */
export function classifyMaterialForm(input: {
  name: string;
  materialType?: string | null;
  isRaw?: boolean | null;
  isPure?: boolean | null;
}): MaterialForm {
  const name = input.name.trim();
  if (isGemName(name)) return "gem";

  const type = input.materialType?.trim() ?? "";
  if (type && GEM_TYPE_RE.test(type)) return "gem";

  if (input.isRaw === true) return "raw";

  if (RAW_NAME_RE.test(name)) return "raw";
  if (RAW_ONLY_KEYS.has(name.toLowerCase())) return "raw";

  if (type) {
    // Legacy "Ore" labels migrate to Raw
    if (RAW_TYPE_RE.test(type) && !/^refined\b/i.test(type) && !GEM_TYPE_RE.test(type)) {
      return "raw";
    }
    if (REFINED_TYPE_RE.test(type)) return "refined";
    // Legacy UEX-derived types like "Metal" / "Mineral" without raw → refined
    if (!RAW_TYPE_RE.test(type)) return "refined";
  }

  if (input.isPure === true) return "refined";

  return "refined";
}

export function partitionByForm<T>(
  items: T[],
  getForm: (item: T) => MaterialForm,
): { raw: T[]; refined: T[]; gem: T[] } {
  const raw: T[] = [];
  const refined: T[] = [];
  const gem: T[] = [];
  for (const item of items) {
    const form = getForm(item);
    if (form === "raw") raw.push(item);
    else if (form === "gem") gem.push(item);
    else refined.push(item);
  }
  return { raw, refined, gem };
}

export const FORM_ORDER: MaterialForm[] = ["raw", "refined", "gem"];
