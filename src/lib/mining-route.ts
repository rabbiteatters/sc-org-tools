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
  /** Extra prefill fields for `#add-entry/<name>?location=...&source=...`. */
  params: Record<string, string>;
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
  const [rawArg, rawQuery = ""] = rest.join("/").split("?");
  const arg = rawArg ? safeDecode(rawArg).trim() : "";
  const takesArg = tab === "storage" || tab === "add";
  const params: Record<string, string> = {};
  if (tab === "add" && rawQuery) {
    for (const [key, value] of new URLSearchParams(rawQuery)) params[key] = value;
  }
  return { tab, arg: takesArg && arg ? arg : null, params };
}

export function miningHref(
  tab: MiningTab,
  arg?: string | null,
  params?: Record<string, string | null | undefined>,
): string {
  const id = MINING_TAB_IDS[tab];
  if (!arg) return `#${id}`;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value) query.set(key, value);
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return `#${id}/${encodeURIComponent(arg)}${suffix}`;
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