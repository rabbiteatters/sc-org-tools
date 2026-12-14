"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_MATERIAL_SORT, type MaterialSort } from "@/lib/material-sort";
import type { MiningTab } from "@/lib/mining-route";

type MiningSearch = {
  query: string;
  setQuery: (query: string) => void;
  /** Name / rarity order of the dock lists; the storage list keeps its own. */
  sort: MaterialSort;
  setSort: (sort: MaterialSort) => void;
};

const MiningSearchContext = createContext<MiningSearch | null>(null);

/** One search shared by the dock bar, the storage table and the entry list. */
export function MiningSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MaterialSort>(DEFAULT_MATERIAL_SORT);
  const value = useMemo(() => ({ query, setQuery, sort, setSort }), [query, sort]);
  return <MiningSearchContext.Provider value={value}>{children}</MiningSearchContext.Provider>;
}

export function useMiningSearch(): MiningSearch | null {
  return useContext(MiningSearchContext);
}

const RANGE_HINT =
  "Ranges: rare+ epic- (above / below) · rare++ epic-- (inclusive) · >900 <500 700-900 common-rare · b5+ b3-b6 · ore / gems · common + uncommon or common, uncommon = either · or / not: gems not common, epic or >900";

export const SEARCH_CONTEXT: Record<MiningTab, { label: string; placeholder: string; title: string }> = {
  add: {
    label: "Filter dock materials",
    placeholder: "Search materials, gems, rare+, >900…",
    title: RANGE_HINT,
  },
  list: {
    label: "Filter entries and dock materials",
    placeholder: "Search entries: material, location, notes, gems, 900+…",
    title: `Filters the entry list and the dock. Plain words also match location, session, notes and state. ${RANGE_HINT}`,
  },
  storage: {
    label: "Filter storage and dock materials",
    placeholder: "Search storage: Quantainium, Legendary, Daymar, refined, >900…",
    title: `Filters the storage table and the dock. Plain words also match location and state (refined, unrefined). ${RANGE_HINT}`,
  },
};
