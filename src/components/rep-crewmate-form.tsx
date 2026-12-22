"use client";

import { useRouter } from "@/lib/use-router";
import { useTransition } from "react";
import {
  addCrewmateAction,
  type ActionResult,
} from "@/app/rep-actions";
import { useNoticeToast } from "@/components/notice-toast";

export function RepCrewmateForm() {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      const result: ActionResult = await addCrewmateAction(formData);
      if (!result.ok) {
        showNotice({ kind: "error", text: result.error });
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
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Adding…" : "Add crewmate"}
        </button>
      </div>
    </form>
  );
}
