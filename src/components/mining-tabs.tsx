"use client";

import { useSyncExternalStore, type ReactNode } from "react";

type TabKey = "add" | "list" | "storage";

const TABS: { key: TabKey; id: string; label: string }[] = [
  { key: "add", id: "add-entry", label: "Add entry" },
  { key: "list", id: "entry-list", label: "View entry list" },
  { key: "storage", id: "storage", label: "View storage" },
];

const HASH_ALIASES: Record<string, TabKey> = {
  "add-entry": "add",
  "add-run": "add",
  "entry-list": "list",
  summary: "list",
  runs: "list",
  storage: "storage",
  inventory: "storage",
};

const DEFAULT_TAB: TabKey = "list";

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

function tabFromHash(hash: string): TabKey {
  return HASH_ALIASES[hash.replace(/^#/, "")] ?? DEFAULT_TAB;
}

function selectTab(key: TabKey) {
  const id = TABS.find((tab) => tab.key === key)!.id;
  window.history.replaceState(null, "", `#${id}`);
  listeners.forEach((listener) => listener());
}

type MiningTabsProps = {
  add: ReactNode;
  list: ReactNode;
  storage: ReactNode;
};

/**
 * Switches between the three Mining sections. All sections stay mounted (only
 * hidden), so a half-filled form survives a trip to the list. The active tab
 * lives in the URL hash so links such as /#storage work.
 */
export function MiningTabs({ add, list, storage }: MiningTabsProps) {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  const active = tabFromHash(hash);
  const content: Record<TabKey, ReactNode> = { add, list, storage };

  return (
    <>
      <div className="view-switch" role="tablist" aria-label="Mining views">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`${tab.id}-tab`}
            aria-selected={active === tab.key}
            aria-controls={tab.id}
            className={active === tab.key ? "btn-primary" : "btn-secondary"}
            onClick={() => selectTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {TABS.map((tab) => (
        <div
          key={tab.key}
          id={tab.id}
          role="tabpanel"
          aria-labelledby={`${tab.id}-tab`}
          hidden={active !== tab.key}
        >
          {content[tab.key]}
        </div>
      ))}
    </>
  );
}