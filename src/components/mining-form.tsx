"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  addMiningEntryAction,
  updateMiningEntryAction,
  type ActionResult,
} from "@/app/actions";
import { MATERIAL_SUGGESTIONS } from "@/lib/mining-constants";
import type { MiningEntry } from "@/lib/mining-types";

type MiningFormProps = {
  entry?: MiningEntry;
  onDone?: () => void;
};

function toLocalInputValue(iso: string | undefined): string {
  if (!iso) {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60_000);
    return local.toISOString().slice(0, 16);
  }
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function MiningForm({ entry, onDone }: MiningFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    const minedAt = String(formData.get("minedAt") ?? "").trim();
    if (minedAt) {
      formData.set("minedAt", new Date(minedAt).toISOString());
    }
    startTransition(async () => {
      const result: ActionResult = entry
        ? await updateMiningEntryAction(entry.id, formData)
        : await addMiningEntryAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDone?.();
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="entry-form">
      <div className="form-grid">
        <label className="field">
          <span>Material</span>
          <input
            name="materialName"
            list="material-suggestions"
            required
            defaultValue={entry?.material_name ?? ""}
            placeholder="Quantanium"
            autoComplete="off"
          />
          <datalist id="material-suggestions">
            {MATERIAL_SUGGESTIONS.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>

        <label className="field">
          <span>Type</span>
          <input
            name="materialType"
            defaultValue={entry?.material_type ?? ""}
            placeholder="Inert / ore / gem"
            autoComplete="off"
          />
        </label>

        <label className="field">
          <span>Quantity (SCU / units)</span>
          <input
            name="quantity"
            type="number"
            inputMode="decimal"
            step="any"
            min="0.001"
            required
            defaultValue={entry?.quantity ?? ""}
            placeholder="12.5"
          />
        </label>

        <label className="field">
          <span>Quality / purity %</span>
          <input
            name="quality"
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            max="100"
            required
            defaultValue={entry?.quality ?? ""}
            placeholder="87.4"
          />
        </label>

        <label className="field">
          <span>Location</span>
          <input
            name="location"
            defaultValue={entry?.location ?? ""}
            placeholder="Lyria / Aaron Halo"
            autoComplete="off"
          />
        </label>

        <label className="field">
          <span>Session</span>
          <input
            name="sessionName"
            defaultValue={entry?.session_name ?? ""}
            placeholder="Friday night run"
            autoComplete="off"
          />
        </label>

        <label className="field field-span">
          <span>Mined at</span>
          <input
            name="minedAt"
            type="datetime-local"
            defaultValue={toLocalInputValue(entry?.mined_at)}
          />
        </label>

        <label className="field field-span">
          <span>Notes</span>
          <textarea
            name="notes"
            rows={3}
            defaultValue={entry?.notes ?? ""}
            placeholder="Rocks, ship loadout, market notes…"
          />
        </label>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending
            ? "Saving…"
            : entry
              ? "Update entry"
              : "Log haul"}
        </button>
        {entry && onDone ? (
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
