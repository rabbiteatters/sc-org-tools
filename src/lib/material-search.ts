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
 * Plain words also match the logged location and the stocked state (raw, unrefined, refined),
 * the same things the storage list filters on.
 * The exact words ore / gem (or ores / gems) filter by material type.
 * Operators: "or" (or |) starts an alternative search; "and" (or &, "+", ",")
 * joins terms as described below; "not" (or a leading !) negates the next term
 * or group: e.g. gems not legendary, rare++ or >900.
 * A "+" or "," between two terms (or on its own) joins them: terms of the same kind are
 * alternatives (common + uncommon shows both), different kinds must all match
 * (epic+900++ = epic AND 900++). Separate words (spaces only) must all match.
 */

type RangeKind = "rarity" | "quality" | "band";

type RangeFilter = { kind: RangeKind; min: number; max: number };

type Operand = { kind: RangeKind; value: number };

type MaterialKind = "ore" | "gem";

type Chain = { words: string[]; ranges: RangeFilter[]; negate: boolean };

type Alternative = { chains: Chain[]; kinds: MaterialKind[]; notKinds: MaterialKind[] };

export type ParsedSearch = { alternatives: Alternative[] };

export function searchIsEmpty(search: ParsedSearch): boolean {
  return search.alternatives.length === 0;
}

const OR_TOKENS = new Set(["or", "|", "||"]);
const AND_TOKENS = new Set(["and", "&", "&&"]);
const NOT_TOKENS = new Set(["not", "!"]);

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
  const alternatives: Alternative[] = [];
  const blank = (): Alternative => ({ chains: [], kinds: [], notKinds: [] });
  let current = blank();
  const flush = () => {
    if (current.chains.length || current.kinds.length || current.notKinds.length) {
      alternatives.push(current);
    }
    current = blank();
  };
  let joinNext = false;
  let negateNext = false;
  const tokens = query
    .toLowerCase()
    .replace(/,/g, " + ")
    .split(/\s+/)
    .filter(Boolean);
  for (let token of tokens) {
    if (OR_TOKENS.has(token)) {
      flush();
      joinNext = false;
      negateNext = false;
      continue;
    }
    if (token === "+" || AND_TOKENS.has(token)) {
      joinNext = current.chains.length > 0;
      continue;
    }
    if (NOT_TOKENS.has(token)) {
      negateNext = true;
      continue;
    }
    if (token.length > 1 && token.startsWith("!")) {
      negateNext = true;
      token = token.slice(1);
    }
    const negate = negateNext;
    negateNext = false;
    const kind = KIND_WORDS[token];
    if (kind) {
      const list = negate ? current.notKinds : current.kinds;
      if (!list.includes(kind)) list.push(kind);
      joinNext = false;
      continue;
    }
    const whole = parseTerm(token);
    const parts = whole ? [token] : token.split(/(?<=[^+])\+(?=[^+])/);
    const chain: Chain = joinNext
      ? current.chains[current.chains.length - 1]
      : { words: [], ranges: [], negate };
    if (!joinNext) current.chains.push(chain);
    joinNext = false;
    for (const part of parts) {
      const range = whole ?? parseTerm(part);
      if (range) chain.ranges.push(range);
      else chain.words.push(part);
    }
  }
  flush();
  return { alternatives };
}

export function matchesMaterialSearch(
  item: {
    name: string;
    rarity: MaterialRarity;
    quality: number | null;
    isGem: boolean;
    /** Extra text plain words may also match (location, notes, ...). */
    extra?: string;
    /** Whole words (state names) a plain word may match from the start, so "refined" skips "unrefined". */
    states?: string[];
  },
  search: ParsedSearch | string,
): boolean {
  const { alternatives } = typeof search === "string" ? parseSearch(search) : search;
  if (!alternatives.length) return true;
  const name = item.name.toLowerCase();
  const extra = item.extra?.toLowerCase() ?? "";
  const states = item.states ?? [];
  const label = rarityLabel(item.rarity).toLowerCase();
  const rank = RANKED.indexOf(item.rarity);
  const itemKind: MaterialKind = item.isGem ? "gem" : "ore";
  const rangeHit = (range: RangeFilter) => {
    if (range.kind === "rarity") return rank >= 0 && rank >= range.min && rank <= range.max;
    if (item.quality == null) return false;
    const value = range.kind === "band" ? bandForQuality(item.quality).band : item.quality;
    return value >= range.min && value <= range.max;
  };
  const chainHit = (chain: Chain) => {
    const wordsOk =
      !chain.words.length ||
      chain.words.some(
        (word) =>
          name.includes(word) ||
          extra.includes(word) ||
          (word.length >= 3 && states.some((state) => state.startsWith(word))) ||
          (word.length >= 3 && label.startsWith(word)),
      );
    if (!wordsOk) return false;
    return (["rarity", "quality", "band"] as const).every((kind) => {
      const ofKind = chain.ranges.filter((range) => range.kind === kind);
      return !ofKind.length || ofKind.some(rangeHit);
    });
  };
  return alternatives.some(
    (alt) =>
      (!alt.kinds.length || alt.kinds.includes(itemKind)) &&
      !alt.notKinds.includes(itemKind) &&
      alt.chains.every((chain) => chainHit(chain) !== chain.negate),
  );
}
