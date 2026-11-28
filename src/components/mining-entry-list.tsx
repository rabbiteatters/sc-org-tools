"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteMiningEntryAction } from "@/app/actions";
import {
  classifyMaterialForm,
  formLabel,
} from "@/lib/material-form";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";
import { MiningForm } from "./mining-form";

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/London",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function MiningEntryList({
  entries,
  minables,
}: {
  entries: MiningEntry[];
  minables: MinablesPayload;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleDelete(id: string) {
    if (!window.confirm("Delete this mining entry?")) return;
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await deleteMiningEntryAction(id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (editingId === id) setEditingId(null);
      router.refresh();
    });
  }

  if (entries.length === 0) {
    return (
      <p className="empty-state">
        No hauls logged yet. Record your first material above.
      </p>
    );
  }

  return (
    <div className="entry-list">
      {error ? <p className="form-error">{error}</p> : null}
      {entries.map((entry) => (
        <article key={entry.id} className="entry-row">
          {editingId === entry.id ? (
            <MiningForm
              entry={entry}
              minables={minables}
              onDone={() => setEditingId(null)}
            />
          ) : (
            <>
              <div className="entry-main">
                <div className="entry-title-row">
                  <h3>
                    {entry.material_name}
                    {(() => {
                      const form = classifyMaterialForm({
                        name: entry.material_name,
                        materialType: entry.material_type,
                      });
                      return (
                        <span className={`form-badge form-badge-${form}`}>
                          {formLabel(form)}
                        </span>
                      );
                    })()}
                  </h3>
                  <span className="quality-pill">
                    {formatQty(entry.quality)}%
                  </span>
                </div>
                <p className="entry-meta">
                  <strong>{formatQty(entry.quantity)}</strong>
                  {entry.material_type ? <> · {entry.material_type}</> : null}
                  {entry.location ? <> · {entry.location}</> : null}
                  {entry.session_name ? <> · {entry.session_name}</> : null}
                </p>
                {entry.notes ? <p className="entry-notes">{entry.notes}</p> : null}
                <p className="entry-time">{formatWhen(entry.mined_at)}</p>
              </div>
              <div className="entry-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setEditingId(entry.id)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={pendingId === entry.id}
                  onClick={() => handleDelete(entry.id)}
                >
                  {pendingId === entry.id ? "Deleting…" : "Delete"}
                </button>
              </div>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
