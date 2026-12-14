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
 * A "+" or "," between two terms (or on its own) joins them: terms of the same kind are
 * alternatives (common + uncommon shows both), different kinds must all match
 * (epic+900++ = epic AND 900++). Separate words (spaces only) must all match.
 */

type RangeKind = "rarity" | "quality" | "band";

type RangeFilter = { kind: RangeKind; min: number; max: number };

type Operand = { kind: RangeKind; value: number };

type MaterialKind = "ore" | "gem";

type Chain = { words: string[]; ranges: RangeFilter[] };

export type ParsedSearch = { chains: Chain[]; kinds: MaterialKind[] };

export function searchIsEmpty(search: ParsedSearch): boolean {
  return !search.chains.length && !search.kinds.length;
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
  const chains: Chain[] = [];
  const kinds: MaterialKind[] = [];
  let joinNext = false;
  for (const token of query.toLowerCase().replace(/,/g, " + ").split(/\s+/).filter(Boolean)) {
    if (token === "+") {
      joinNext = chains.length > 0;
      continue;
    }
    const kind = KIND_WORDS[token];
    if (kind) {
      if (!kinds.includes(kind)) kinds.push(kind);
      continue;
    }
    const whole = parseTerm(token);
    const parts = whole ? [token] : token.split(/(?<=[^+])\+(?=[^+])/);
    const chain: Chain = joinNext ? chains[chains.length - 1] : { words: [], ranges: [] };
    if (!joinNext) chains.push(chain);
    joinNext = false;
    for (const part of parts) {
      const range = whole ?? parseTerm(part);
      if (range) chain.ranges.push(range);
      else chain.words.push(part);
    }
  }
  return { chains, kinds };
}

export function matchesMaterialSearch(
  item: { name: string; rarity: MaterialRarity; quality: number | null; isGem: boolean },
  search: ParsedSearch | string,
): boolean {
  const { chains, kinds } = typeof search === "string" ? parseSearch(search) : search;
  if (kinds.length && !kinds.includes(item.isGem ? "gem" : "ore")) return false;
  const name = item.name.toLowerCase();
  const label = rarityLabel(item.rarity).toLowerCase();
  const rank = RANKED.indexOf(item.rarity);
  const rangeHit = (range: RangeFilter) => {
    if (range.kind === "rarity") return rank >= range.min && rank <= range.max && rank >= 0;
    if (item.quality == null) return false;
    const value = range.kind === "band" ? bandForQuality(item.quality).band : item.quality;
    return value >= range.min && value <= range.max;
  };
  return chains.every((chain) => {
    const wordsOk =
      !chain.words.length ||
      chain.words.some((word) => name.includes(word) || (word.length >= 3 && label.startsWith(word)));
    if (!wordsOk) return false;
    return (["rarity", "quality", "band"] as const).every((kind) => {
      const ofKind = chain.ranges.filter((range) => range.kind === kind);
      return !ofKind.length || ofKind.some(rangeHit);
    });
  });
}
