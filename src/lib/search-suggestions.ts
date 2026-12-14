import { RARITY_ORDER, rarityLabel } from "@/lib/material-rarity";

export type SuggestionType =
  | "ore"
  | "gem"
  | "rarity"
  | "location"
  | "state"
  | "type"
  | "band"
  | "quality"
  | "logic";

export type Suggestion = {
  type: SuggestionType;
  /** Text that replaces the word being typed. */
  text: string;
  hint?: string;
};

export const SUGGESTION_TYPE_LABEL: Record<SuggestionType, string> = {
  ore: "Ore",
  gem: "Gem",
  rarity: "Rarity",
  location: "Location",
  state: "State",
  type: "Type",
  band: "Band",
  quality: "Quality",
  logic: "Logic",
};

const GROUP_ORDER: SuggestionType[] = [
  "ore",
  "gem",
  "rarity",
  "location",
  "state",
  "type",
  "band",
  "quality",
  "logic",
];

const SEPARATOR = /[\s,]/;
const OPERATORS = new Set(["or", "and", "not", "+", "&", "|", "!"]);
const RANKED_LABELS = RARITY_ORDER.filter((rarity) => rarity !== "unknown").map((rarity) =>
  rarityLabel(rarity),
);

/** Splits the query into the finished terms and the word still being typed. */
export function splitQuery(query: string): { head: string; word: string } {
  let cut = -1;
  for (let index = query.length - 1; index >= 0; index -= 1) {
    if (SEPARATOR.test(query[index])) {
      cut = index;
      break;
    }
  }
  return { head: query.slice(0, cut + 1), word: query.slice(cut + 1) };
}

/** 0 = starts with the word, 1 = a later word starts with it, 2 = contains it, -1 = no match. */
function rank(candidate: string, word: string): number {
  const text = candidate.toLowerCase();
  if (text.startsWith(word)) return 0;
  if (text.split(/[\s()-]+/).some((part) => part && part.startsWith(word))) return 1;
  return word.length >= 2 && text.includes(word) ? 2 : -1;
}

export function applySuggestion(query: string, suggestion: Suggestion): string {
  return `${splitQuery(query).head}${suggestion.text} `;
}

export type SuggestionSource = {
  materials: { name: string; isGem: boolean }[];
  locations: string[];
};

const LIMIT = 8;

/**
 * Recommendations for the word being typed. A separator (space or comma) ends
 * the word, so the next word is matched on its own; accepting a suggestion
 * adds that separator, which starts the next recommendation round.
 */
export function suggest(query: string, source: SuggestionSource): Suggestion[] {
  const { head, word } = splitQuery(query);
  const w = word.toLowerCase();
  const headLower = head.toLowerCase();
  const headTokens = headLower.split(/[\s,]+/).filter(Boolean);
  const last = headTokens[headTokens.length - 1] ?? "";
  const padded = ` ${headTokens.join(" ")} `;
  const fresh = (text: string) => !padded.includes(` ${text.toLowerCase()} `);

  const ranked: { suggestion: Suggestion; rank: number }[] = [];
  const seen = new Set<string>();
  const add = (suggestion: Suggestion, matchRank = w ? 0 : ranked.length) => {
    const key = `${suggestion.type}:${suggestion.text.toLowerCase()}`;
    if (seen.has(key) || !fresh(suggestion.text)) return;
    seen.add(key);
    ranked.push({ suggestion, rank: matchRank });
  };

  const starters = () => {
    add({ type: "type", text: "ore", hint: "ores only" });
    add({ type: "type", text: "gems", hint: "gems only" });
    add({ type: "state", text: "refined", hint: "stocked refined" });
    add({ type: "state", text: "unrefined", hint: "stocked unrefined" });
    for (const label of [...RANKED_LABELS].reverse()) add({ type: "rarity", text: label });
  };

  if (!w) {
    if (!head.trim()) {
      starters();
    } else if (OPERATORS.has(last)) {
      starters();
    } else {
      add({ type: "logic", text: "or", hint: "either search" });
      add({ type: "logic", text: "not", hint: "leave out the next term" });
      add({ type: "logic", text: "and", hint: "both terms" });
      starters();
    }
  } else {
    for (const material of source.materials) {
      const name = material.name;
      const matchRank = rank(name, w);
      if (matchRank >= 0) add({ type: material.isGem ? "gem" : "ore", text: name }, matchRank);
    }
    for (const label of RANKED_LABELS) {
      if (label.toLowerCase().startsWith(w)) add({ type: "rarity", text: label });
      if (label.toLowerCase() === w) {
        add({ type: "rarity", text: `${w}++`, hint: `${label} and above` });
        add({ type: "rarity", text: `${w}--`, hint: `${label} and below` });
      }
    }
    for (const location of source.locations) {
      const matchRank = rank(location, w);
      if (matchRank >= 0) add({ type: "location", text: location }, matchRank);
    }
    for (const state of ["refined", "unrefined", "raw"]) {
      if (state.startsWith(w)) add({ type: "state", text: state });
    }
    for (const [text, hint] of [
      ["ore", "ores only"],
      ["gems", "gems only"],
    ]) {
      if (text.startsWith(w)) add({ type: "type", text, hint });
    }
    if (/^b[1-8]?$/.test(w)) {
      for (let band = 1; band <= 8; band += 1) {
        if (`b${band}`.startsWith(w)) add({ type: "band", text: `b${band}`, hint: `quality band ${band}` });
      }
    }
    const exactBand = /^b([1-8])$/.exec(w);
    if (exactBand) {
      add({ type: "band", text: `${w}++`, hint: `band ${exactBand[1]} and up` });
      add({ type: "band", text: `${w}--`, hint: `band ${exactBand[1]} and down` });
    }
    if (/^\d{1,4}$/.test(w)) {
      add({ type: "quality", text: `${w}++`, hint: `quality ${w} or more` });
      add({ type: "quality", text: `${w}--`, hint: `quality ${w} or less` });
    }
    const operators: [string, string][] = [
      ["not", "leave out the next term"],
      ...(head.trim() ? ([["or", "either search"], ["and", "both terms"]] as [string, string][]) : []),
    ];
    for (const [text, hint] of operators) {
      if (text.startsWith(w)) add({ type: "logic", text, hint });
    }
  }

  return ranked
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        GROUP_ORDER.indexOf(a.suggestion.type) - GROUP_ORDER.indexOf(b.suggestion.type),
    )
    .slice(0, LIMIT)
    .map((item) => item.suggestion);
}
