/** Ore vs refined classification for minables / inventory / summaries. */

export type MaterialForm = "ore" | "refined";

/**
 * UEX extractables that are raw-only and omit "(Ore)" / "(Raw)" in the name.
 * Kept in sync with UEX `is_raw=1` commodities that fail the name heuristic.
 */
export const ORE_ONLY_NAMES = [
  "Aphorite",
  "Beradom",
  "Dolivine",
  "Feynmaline",
  "Glacosite",
  "Hadanite",
  "Inert Materials",
  "Janalite",
] as const;

const ORE_ONLY_KEYS = new Set(
  ORE_ONLY_NAMES.map((name) => name.trim().toLowerCase()),
);

const ORE_NAME_RE = /\(\s*(ore|raw)\s*\)/i;
const ORE_TYPE_RE = /\b(ore|raw)\b/i;
const REFINED_TYPE_RE = /\b(refined|pure|processed)\b/i;

export function formLabel(form: MaterialForm): string {
  return form === "ore" ? "Ore" : "Refined";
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
 * Classify a material as ore or refined.
 *
 * Priority:
 * 1. Explicit UEX flags when provided (`isRaw` / `isPure` — raw wins)
 * 2. Name suffixes like "(Ore)" / "(Raw)" (covers UEX flag mismatches)
 * 3. Known ore-only commodity names
 * 4. Stored `materialType` keywords (Ore / Raw / Refined / Pure)
 * 5. Default: refined (matches UEX bare metal/mineral names used in craft recipes)
 */
export function classifyMaterialForm(input: {
  name: string;
  materialType?: string | null;
  isRaw?: boolean | null;
  isPure?: boolean | null;
}): MaterialForm {
  if (input.isRaw === true) return "ore";

  const name = input.name.trim();
  if (ORE_NAME_RE.test(name)) return "ore";
  if (ORE_ONLY_KEYS.has(name.toLowerCase())) return "ore";

  const type = input.materialType?.trim() ?? "";
  if (type) {
    if (ORE_TYPE_RE.test(type) && !/^refined\b/i.test(type)) return "ore";
    if (REFINED_TYPE_RE.test(type)) return "refined";
    // Legacy UEX-derived types like "Metal" / "Mineral" without ore → refined
    if (!ORE_TYPE_RE.test(type)) return "refined";
  }

  // is_pure alone does not force refined when name already classified above
  if (input.isPure === true) return "refined";

  return "refined";
}

export function partitionByForm<T>(
  items: T[],
  getForm: (item: T) => MaterialForm,
): { ore: T[]; refined: T[] } {
  const ore: T[] = [];
  const refined: T[] = [];
  for (const item of items) {
    if (getForm(item) === "ore") ore.push(item);
    else refined.push(item);
  }
  return { ore, refined };
}
