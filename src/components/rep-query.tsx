"use client";

import { useMemo, useState } from "react";
import type {
  CrewmateReputation,
  FactionCatalogPayload,
} from "@/lib/faction-types";
import { unlockRepForKind } from "@/lib/faction-catalog-client";

type RepQueryProps = {
  rows: CrewmateReputation[];
  catalog: FactionCatalogPayload;
};

export function RepQuery({ rows, catalog }: RepQueryProps) {
  const [factionId, setFactionId] = useState("");
  const [missionKind, setMissionKind] = useState("");
  const [minRep, setMinRep] = useState("");

  const selectedFaction = useMemo(
    () => catalog.factions.find((faction) => faction.id === factionId) ?? null,
    [catalog.factions, factionId],
  );

  const kindOptions = useMemo(() => {
    if (selectedFaction?.missionKinds.length) {
      return selectedFaction.missionKinds.map((entry) => entry.kind);
    }
    return catalog.missionKinds;
  }, [selectedFaction, catalog.missionKinds]);

  const effectiveMin = useMemo(() => {
    const typed = Number(minRep);
    if (minRep.trim() !== "" && Number.isFinite(typed)) return typed;
    if (selectedFaction && missionKind) {
      const unlock = unlockRepForKind(selectedFaction, missionKind);
      if (unlock != null) return unlock;
    }
    return null;
  }, [minRep, selectedFaction, missionKind]);

  const matches = useMemo(() => {
    return rows.filter((row) => {
      if (factionId && row.faction_id !== factionId) return false;
      if (effectiveMin != null && row.rep_value < effectiveMin) return false;
      if (missionKind) {
        const faction =
          catalog.factions.find((entry) => entry.id === row.faction_id) ?? null;
        if (!faction) return false;
        const hasKind = faction.missionKinds.some(
          (entry) => entry.kind.toLowerCase() === missionKind.toLowerCase(),
        );
        if (!hasKind) return false;
        const unlock = unlockRepForKind(faction, missionKind);
        if (unlock != null && row.rep_value < unlock) return false;
      }
      return true;
    });
  }, [rows, factionId, effectiveMin, missionKind, catalog.factions]);

  return (
    <div className="entry-form">
      <div className="form-grid">
        <label className="field">
          <span>Faction</span>
          <select
            value={factionId}
            onChange={(event) => {
              setFactionId(event.target.value);
              setMissionKind("");
            }}
          >
            <option value="">Any faction</option>
            {catalog.factions.map((faction) => (
              <option key={faction.id} value={faction.id}>
                {faction.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Mission type / kind</span>
          <select
            value={missionKind}
            onChange={(event) => setMissionKind(event.target.value)}
          >
            <option value="">Any kind</option>
            {kindOptions.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Min rep threshold</span>
          <input
            type="number"
            step="1"
            value={minRep}
            onChange={(event) => setMinRep(event.target.value)}
            placeholder={
              effectiveMin != null && minRep.trim() === ""
                ? `Auto ${Math.round(effectiveMin)} from mission kind`
                : "e.g. 2200"
            }
          />
        </label>
        <label className="field">
          <span>Effective threshold</span>
          <input
            readOnly
            value={
              effectiveMin != null ? String(Math.round(effectiveMin)) : "None"
            }
          />
        </label>
      </div>

      <p className="panel-lead" style={{ marginBottom: 0 }}>
        {matches.length} crewmate
        {matches.length === 1 ? "" : "s"} match — shared org ledger, anyone can
        view.
      </p>

      {matches.length === 0 ? (
        <p className="empty-state">
          No one meets this filter yet. Raise a crewmate&apos;s rep or loosen
          the threshold.
        </p>
      ) : (
        <ul className="summary-table">
          {matches.map((row) => (
            <li key={row.id}>
              <span className="summary-name">
                {row.crewmate_name}
                {row.crewmate_callsign ? ` (${row.crewmate_callsign})` : ""}
              </span>
              <span className="summary-stat">
                {row.faction_name} · {Math.round(row.rep_value)}
                {row.standing_label ? ` · ${row.standing_label}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
