"use client";

import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition } from "react";
import {
  upsertReputationAction,
  type ActionResult,
} from "@/app/rep-actions";
import type {
  Crewmate,
  CrewmateReputation,
  FactionCatalogPayload,
} from "@/lib/faction-types";
import { standingForValue } from "@/lib/rep-standing";

type RepUpdateFormProps = {
  crewmates: Crewmate[];
  catalog: FactionCatalogPayload;
  editing?: CrewmateReputation | null;
  onDone?: () => void;
};

export function RepUpdateForm({
  crewmates,
  catalog,
  editing = null,
  onDone,
}: RepUpdateFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [crewmateId, setCrewmateId] = useState(
    editing?.crewmate_id ?? crewmates[0]?.id ?? "",
  );
  const [factionId, setFactionId] = useState(
    editing?.faction_id ?? catalog.factions[0]?.id ?? "",
  );
  const [repValue, setRepValue] = useState(
    editing ? String(editing.rep_value) : "0",
  );
  const [notes, setNotes] = useState(editing?.notes ?? "");

  const selectedFaction = useMemo(
    () => catalog.factions.find((faction) => faction.id === factionId) ?? null,
    [catalog.factions, factionId],
  );

  const previewStanding = useMemo(() => {
    if (!selectedFaction) return null;
    const value = Number(repValue);
    if (!Number.isFinite(value)) return null;
    return standingForValue(selectedFaction.standings, value);
  }, [selectedFaction, repValue]);

  function handleSubmit(formData: FormData) {
    setError(null);
    formData.set("crewmateId", crewmateId);
    formData.set("factionId", factionId);
    formData.set("factionName", selectedFaction?.name ?? "");
    formData.set("repValue", repValue);
    formData.set("notes", notes);
    if (previewStanding) formData.set("standingLabel", previewStanding);
    startTransition(async () => {
      const result: ActionResult = await upsertReputationAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDone?.();
      router.refresh();
    });
  }

  if (crewmates.length === 0) {
    return (
      <p className="empty-state">
        Add a crewmate first, then record faction reputation on the shared ledger.
      </p>
    );
  }

  if (catalog.factions.length === 0) {
    return (
      <p className="empty-state">
        No factions loaded. Check the wiki API or seed fallback.
      </p>
    );
  }

  return (
    <form action={handleSubmit} className="entry-form">
      <p
        className={`catalog-status catalog-status-${catalog.source}`}
        role="status"
      >
        Factions: Star Citizen Wiki · {catalog.source} ·{" "}
        {catalog.counts.factions} orgs · {catalog.counts.withMissions} with
        mission kinds
        {catalog.fetchedAt
          ? ` · fetched ${new Date(catalog.fetchedAt).toLocaleString()}`
          : ""}
        . {catalog.statusMessage}
      </p>
      <div className="form-grid">
        <label className="field">
          <span>Crewmate</span>
          <select
            value={crewmateId}
            onChange={(event) => setCrewmateId(event.target.value)}
            required
          >
            {crewmates.map((crewmate) => (
              <option key={crewmate.id} value={crewmate.id}>
                {crewmate.name}
                {crewmate.callsign ? ` (${crewmate.callsign})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Faction</span>
          <select
            value={factionId}
            onChange={(event) => setFactionId(event.target.value)}
            required
          >
            {catalog.factions.map((faction) => (
              <option key={faction.id} value={faction.id}>
                {faction.name}
                {faction.factionType ? ` · ${faction.factionType}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Rep value</span>
          <input
            type="number"
            step="1"
            value={repValue}
            onChange={(event) => setRepValue(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Standing (auto)</span>
          <input
            value={previewStanding ?? "—"}
            readOnly
            aria-live="polite"
          />
        </label>
        <label className="field field-span">
          <span>Notes</span>
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="How verified, last mission chain…"
            autoComplete="off"
          />
        </label>
      </div>
      {selectedFaction?.missionKinds.length ? (
        <p className="entry-meta">
          Related mission kinds:{" "}
          {selectedFaction.missionKinds
            .map(
              (entry) =>
                `${entry.kind} (unlock ≥ ${Math.round(entry.unlockRep)})`,
            )
            .join(" · ")}
        </p>
      ) : null}
      {error ? <p className="form-error">{error}</p> : null}
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending
            ? "Saving…"
            : editing
              ? "Update reputation"
              : "Save reputation"}
        </button>
        {editing && onDone ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={onDone}
            disabled={pending}
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
