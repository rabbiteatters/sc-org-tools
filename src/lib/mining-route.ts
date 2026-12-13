"use client";

import { useMemo, useSyncExternalStore } from "react";

export type MiningTab = "add" | "list" | "storage";

export const MINING_TAB_IDS: Record<MiningTab, string> = {
  add: "add-entry",
  list: "entry-list",
  storage: "storage",
};

const HASH_ALIASES: Record<string, MiningTab> = {
  "add-entry": "add",
  "add-run": "add",
  "entry-list": "list",
  summary: "list",
  runs: "list",
  storage: "storage",
  inventory: "storage",
};

export const DEFAULT_MINING_TAB: MiningTab = "list";

export type MiningRoute = {
  tab: MiningTab;
  /** Material name for `#storage/<name>` (detail) and `#add-entry/<name>` (prefill). */
  arg: string | null;
};

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseMiningHash(hash: string): MiningRoute {
  const [head, ...rest] = hash.replace(/^#/, "").split("/");
  const tab = HASH_ALIASES[head] ?? DEFAULT_MINING_TAB;
  const arg = rest.length > 0 ? safeDecode(rest.join("/")).trim() : "";
  const takesArg = tab === "storage" || tab === "add";
  return { tab, arg: takesArg && arg ? arg : null };
}

export function miningHref(tab: MiningTab, arg?: string | null): string {
  const id = MINING_TAB_IDS[tab];
  return arg ? `#${id}/${encodeURIComponent(arg)}` : `#${id}`;
}

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

function getHash() {
  return window.location.hash;
}

function getServerHash() {
  return "";
}

/** Current Mining view and material argument, read from the URL hash. */
export function useMiningRoute(): MiningRoute {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  return useMemo(() => parseMiningHash(hash), [hash]);
}

/** Switch view without adding a history entry. */
export function replaceMiningRoute(tab: MiningTab, arg?: string | null) {
  window.history.replaceState(null, "", miningHref(tab, arg));
  listeners.forEach((listener) => listener());
}