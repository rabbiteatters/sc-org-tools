import {
  RARITY_ORDER,
  rarityLabel,
  type MaterialRarity,
} from "@/lib/material-rarity";
import { bandForQuality } from "@/lib/ore-quality-types";

/**
 * Material search: plain words match the name or a rarity label, and range
 * terms filter by rarity, quality or band:
 *   rare+  >rare  <epic  epic-  rare++  epic--  common-rare   rarity
 *   900+   >800   <500   800--  700-900                       highest quality (0-1000)
 *   b5+    >b4    <b6    b5++   b3-b6                         quality band (1-8)
 * A single "+" / "-" (leading or trailing) is exclusive, the same as ">" / "<".
 * Doubled "++" / "--" (leading or trailing) is inclusive, the same as ">=" / "<=".
 * The exact words ore / gem (or ores / gems) filter by material type.
 * A "+" between two terms (or on its own) means "and": epic+900+ = epic + 900+ = epic 900+.
 */

type RangeKind = "rarity" | "quality" | "band";

type RangeFilter = { kind: RangeKind; min: number; max: number };

type Operand = { kind: RangeKind; value: number };

type MaterialKind = "ore" | "gem";

export type ParsedSearch = { words: string[]; ranges: RangeFilter[]; kinds: MaterialKind[] };

export function searchIsEmpty(search: ParsedSearch): boolean {
  return !search.words.length && !search.ranges.length && !search.kinds.length;
}

const KIND_WORDS: Record<string, MaterialKind> = { ore: "ore", ores: "ore", gem: "gem", gems: "gem" };

const RANKED: MaterialRarity[] = RARITY_ORDER.filter((rarity) => rarity !== "unknown");

function parseOperand(text: string): Operand | null {
  if (/^\d{1,4}$/.test(text)) {
    const value = Number(text);
    return value <= 1000 ? { kind: "quality", value } : null;
  }
  const band = /^b([1-8])$/.exec(text);
  if (band) return { kind: "band", value: Number(band[1]) };
  if (text.length >= 3) {
    const index = RANKED.findIndex((rarity) => rarityLabel(rarity).toLowerCase().startsWith(text));
    if (index >= 0) return { kind: "rarity", value: index };
  }
  return null;
}

function parseTerm(word: string): RangeFilter | null {
  const between = /^([a-z0-9]+)-([a-z0-9]+)$/.exec(word);
  if (between) {
    const a = parseOperand(between[1]);
    const b = parseOperand(between[2]);
    if (a && b && a.kind === b.kind) {
      return { kind: a.kind, min: Math.min(a.value, b.value), max: Math.max(a.value, b.value) };
    }
    return null;
  }
  const single = /^(>=|<=|\+\+|--|>|<|\+|-)?([a-z0-9]+)(\+\+|--|\+|-)?$/.exec(word);
  if (!single) return null;
  const [, prefix, operandText, suffix] = single;
  if ((!prefix && !suffix) || (prefix && suffix)) return null;
  const operand = parseOperand(operandText);
  if (!operand) return null;
  const { kind, value } = operand;
  const top = kind === "rarity" ? RANKED.length - 1 : kind === "band" ? 8 : 1000;
  const bottom = kind === "band" ? 1 : 0;
  switch (prefix ?? suffix) {
    case ">=":
    case "++":
      return { kind, min: value, max: top };
    case "<=":
    case "--":
      return { kind, min: bottom, max: value };
    case ">":
    case "+":
      return { kind, min: value + 1, max: top };
    default:
      return { kind, min: bottom, max: value - 1 };
  }
}

export function parseSearch(query: string): ParsedSearch {
  const words: string[] = [];
  const ranges: RangeFilter[] = [];
  const kinds: MaterialKind[] = [];
  for (const token of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    if (token === "+") continue;
    const kind = KIND_WORDS[token];
    if (kind) {
      if (!kinds.includes(kind)) kinds.push(kind);
      continue;
    }
    const whole = parseTerm(token);
    if (whole) {
      ranges.push(whole);
      continue;
    }
    for (const part of token.split(/(?<=[^+])\+(?=[^+])/)) {
      const range = parseTerm(part);
      if (range) ranges.push(range);
      else words.push(part);
    }
  }
  return { words, ranges, kinds };
}

export function matchesMaterialSearch(
  item: { name: string; rarity: MaterialRarity; quality: number | null; isGem: boolean },
  search: ParsedSearch | string,
): boolean {
  const { words, ranges, kinds } = typeof search === "string" ? parseSearch(search) : search;
  const name = item.name.toLowerCase();
  const label = rarityLabel(item.rarity).toLowerCase();
  const wordsOk = words.every(
    (word) => name.includes(word) || (word.length >= 3 && label.startsWith(word)),
  );
  if (!wordsOk) return false;
  if (kinds.length && !kinds.includes(item.isGem ? "gem" : "ore")) return false;
  return ranges.every((range) => {
    if (range.kind === "rarity") {
      const rank = RANKED.indexOf(item.rarity);
      return rank >= 0 && rank >= range.min && rank <= range.max;
    }
    if (item.quality == null) return false;
    const value = range.kind === "band" ? bandForQuality(item.quality).band : item.quality;
    return value >= range.min && value <= range.max;
  });
}
