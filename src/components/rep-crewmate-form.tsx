"use client";

import { useRouter } from "@/lib/use-router";
import { useState, useTransition } from "react";
import {
  addCrewmateAction,
  type ActionResult,
} from "@/app/rep-actions";

export function RepCrewmateForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result: ActionResult = await addCrewmateAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="entry-form">
      <div className="form-grid">
        <label className="field">
          <span>Name</span>
          <input name="name" required placeholder="Crewmate name" autoComplete="off" />
        </label>
        <label className="field">
          <span>Callsign (optional)</span>
          <input name="callsign" placeholder="Handle / callsign" autoComplete="off" />
        </label>
        <label className="field field-span">
          <span>Notes</span>
          <input name="notes" placeholder="Role, shift, ship…" autoComplete="off" />
        </label>
      </div>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Adding…" : "Add crewmate"}
        </button>
      </div>
    </form>
  );
}
