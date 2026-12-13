"use client";

import { useRouter } from "@/lib/use-router";
import { useState, useTransition } from "react";
import {
  deleteReputationAction,
  type ActionResult,
} from "@/app/rep-actions";
import { RepUpdateForm } from "@/components/rep-update-form";
import type {
  Crewmate,
  CrewmateReputation,
  FactionCatalogPayload,
} from "@/lib/faction-types";

type RepLedgerProps = {
  rows: CrewmateReputation[];
  crewmates: Crewmate[];
  catalog: FactionCatalogPayload;
};

export function RepLedger({ rows, crewmates, catalog }: RepLedgerProps) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleDelete(id: string) {
    setError(null);
    startTransition(async () => {
      const result: ActionResult = await deleteReputationAction(id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (editingId === id) setEditingId(null);
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <p className="empty-state">
        No reputation rows yet. Anyone in the org can add the first entry above.
      </p>
    );
  }

  return (
    <div className="entry-list">
      {error ? <p className="form-error">{error}</p> : null}
      {rows.map((row) =>
        editingId === row.id ? (
          <div key={row.id} className="entry-row">
            <RepUpdateForm
              crewmates={crewmates}
              catalog={catalog}
              editing={row}
              onDone={() => setEditingId(null)}
            />
          </div>
        ) : (
          <article key={row.id} className="entry-row">
            <div className="entry-title-row">
              <h3>
                {row.crewmate_name}
                {row.crewmate_callsign ? (
                  <span className="summary-stat">
                    {" "}
                    · {row.crewmate_callsign}
                  </span>
                ) : null}
              </h3>
              <span className="badge badge-accent">
                {Math.round(row.rep_value)}
                {row.standing_label ? ` · ${row.standing_label}` : ""}
              </span>
            </div>
            <p className="entry-meta">{row.faction_name}</p>
            {row.notes ? <p className="entry-notes">{row.notes}</p> : null}
            <p className="entry-time">
              Updated {new Date(row.updated_at).toLocaleString()}
            </p>
            <div className="entry-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={pending}
                onClick={() => setEditingId(row.id)}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={pending}
                onClick={() => handleDelete(row.id)}
              >
                Delete
              </button>
            </div>
          </article>
        ),
      )}
    </div>
  );
}
