"use client";

import { useRouter } from "@/lib/use-router";
import { useState, useTransition } from "react";
import { deleteCraftAction } from "@/app/craft-actions";
import type { CraftCompletion } from "@/lib/blueprint-types";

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

export function CraftHistory({ crafts }: { crafts: CraftCompletion[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleDelete(id: string) {
    if (
      !window.confirm(
        "Delete this craft record? Materials will return to available inventory.",
      )
    ) {
      return;
    }
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await deleteCraftAction(id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (crafts.length === 0) {
    return (
      <p className="empty-state">No completed crafts yet.</p>
    );
  }

  return (
    <div className="entry-list">
      {error ? <p className="form-error">{error}</p> : null}
      {crafts.map((craft) => (
        <article key={craft.id} className="entry-row">
          <div className="entry-main">
            <div className="entry-title-row">
              <h3>{craft.blueprint_name}</h3>
              <span className="badge badge-accent">×{craft.quantity}</span>
            </div>
            {craft.notes ? <p className="entry-notes">{craft.notes}</p> : null}
            <p className="entry-time">{formatWhen(craft.completed_at)}</p>
          </div>
          <div className="entry-actions">
            <button
              type="button"
              className="btn-danger"
              disabled={pendingId === craft.id}
              onClick={() => handleDelete(craft.id)}
            >
              {pendingId === craft.id ? "Removing…" : "Undo / delete"}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
