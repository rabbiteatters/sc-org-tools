"use client";

import { useMemo, useState } from "react";

import { crewLabel, HoldingsList } from "@/components/holdings";
import { useMiningSearch } from "@/components/mining-search";
import type { Crewmate } from "@/lib/faction-types";
import { matchesMaterialSearch, parseSearch } from "@/lib/material-search";
import { STOCK_CATEGORIES, type Holding } from "@/lib/stock-types";

/** Everything members have offered to the guild, across all item types. */
export function SharedStockPanel({
  holdings,
  crewmates,
}: {
  holdings: Holding[];
  crewmates: Crewmate[];
}) {
  const query = useMiningSearch()?.query ?? "";
  const [member, setMember] = useState("");

  const shared = useMemo(
    () => holdings.filter((holding) => holding.shared && holding.holderId),
    [holdings],
  );
  const offering = useMemo(() => {
    const ids = new Set(shared.map((holding) => holding.holderId));
    return crewmates.filter((crew) => ids.has(crew.id));
  }, [shared, crewmates]);

  const visible = useMemo(() => {
    const search = parseSearch(query);
    return shared
      .filter((holding) => !member || holding.holderId === member)
      .filter((holding) =>
        matchesMaterialSearch(
          { name: holding.itemName, rarity: "unknown", quality: null, isGem: false },
          search,
        ),
      )
      .sort((a, b) => a.itemName.localeCompare(b.itemName));
  }, [shared, member, query]);

  return (
    <div className="shared-stock" data-testid="shared-panel">
      <p className="help-text">
        Stock members have offered to the guild. Pick who is taking it and press Take; it then
        moves to them and stops being offered.
      </p>
      <div className="storage-toolbar">
        <div className="filter-group" role="group" aria-label="Offered by">
          <span className="filter-label">Offered by</span>
          <button
            type="button"
            aria-pressed={member === ""}
            className={member === "" ? "form-filter-btn active" : "form-filter-btn"}
            onClick={() => setMember("")}
          >
            Everyone
          </button>
          {offering.map((crew) => (
            <button
              key={crew.id}
              type="button"
              aria-pressed={member === crew.id}
              className={member === crew.id ? "form-filter-btn active" : "form-filter-btn"}
              onClick={() => setMember(crew.id)}
            >
              {crewLabel(crewmates, crew.id)}
            </button>
          ))}
        </div>
      </div>
      <p className="help-text" role="status" data-testid="shared-count">
        {visible.length} shared {visible.length === 1 ? "line" : "lines"}
      </p>
      {STOCK_CATEGORIES.map((category) => {
        const lines = visible.filter((holding) => holding.category === category.value);
        if (lines.length === 0) return null;
        return (
          <section key={category.value} aria-label={`Shared ${category.label.toLowerCase()}`}>
            <h4 className="detail-heading">{category.label}</h4>
            <HoldingsList holdings={lines} crewmates={crewmates} showItem empty="" />
          </section>
        );
      })}
      {visible.length === 0 ? (
        <p className="empty-state">
          Nothing is shared yet. Set a holder and tick Shared on any stock line.
        </p>
      ) : null}
    </div>
  );
}
