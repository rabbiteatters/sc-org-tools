"use client";

import type { ReactNode } from "react";

import {
  MINING_TAB_IDS,
  replaceMiningRoute,
  useMiningRoute,
  type MiningTab,
} from "@/lib/mining-route";

const TABS: { key: MiningTab; label: string }[] = [
  { key: "add", label: "Add entry" },
  { key: "list", label: "View entry list" },
  { key: "storage", label: "View storage" },
];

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
  const { tab: active } = useMiningRoute();
  const content: Record<MiningTab, ReactNode> = { add, list, storage };

  return (
    <>
      <div className="view-switch" role="tablist" aria-label="Mining views">
        {TABS.map((tab) => {
          const id = MINING_TAB_IDS[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${id}-tab`}
              aria-selected={active === tab.key}
              aria-controls={id}
              className={active === tab.key ? "btn-primary" : "btn-secondary"}
              onClick={() => replaceMiningRoute(tab.key)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {TABS.map((tab) => {
        const id = MINING_TAB_IDS[tab.key];
        return (
          <div
            key={tab.key}
            id={id}
            role="tabpanel"
            aria-labelledby={`${id}-tab`}
            hidden={active !== tab.key}
          >
            {content[tab.key]}
          </div>
        );
      })}
    </>
  );
}