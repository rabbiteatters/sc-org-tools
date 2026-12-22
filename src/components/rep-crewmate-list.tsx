"use client";

import { useRouter } from "@/lib/use-router";
import { useTransition } from "react";
import {
  deleteCrewmateAction,
  type ActionResult,
} from "@/app/rep-actions";
import { useNoticeToast } from "@/components/notice-toast";
import type { Crewmate } from "@/lib/faction-types";

export function RepCrewmateList({ crewmates }: { crewmates: Crewmate[] }) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();

  function handleDelete(id: string) {
    startTransition(async () => {
      const result: ActionResult = await deleteCrewmateAction(id);
      if (!result.ok) {
        showNotice({ kind: "error", text: result.error });
        return;
      }
      router.refresh();
    });
  }

  if (crewmates.length === 0) {
    return <p className="empty-state">No crewmates on the roster yet.</p>;
  }

  return (
    <div className="entry-list">
      {crewmates.map((crewmate) => (
        <article key={crewmate.id} className="entry-row">
          <div className="entry-title-row">
            <h3>{crewmate.name}</h3>
            {crewmate.callsign ? (
              <span className="badge badge-accent">{crewmate.callsign}</span>
            ) : null}
          </div>
          {crewmate.notes ? (
            <p className="entry-notes">{crewmate.notes}</p>
          ) : null}
          <p className="entry-time">
            Added {new Date(crewmate.created_at).toLocaleString()}
          </p>
          <div className="entry-actions">
            <button
              type="button"
              className="btn-danger"
              disabled={pending}
              onClick={() => handleDelete(crewmate.id)}
            >
              Remove
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
