"use client";

import "./mining-runs.css";
import { useState } from "react";
import { refineLotsAction, undoRefineAction } from "@/app/actions";
import { canRefine } from "@/lib/mining-run";
import type { MiningEntry, RefineUndo } from "@/lib/mining-types";
import { useRouter } from "@/lib/use-router";

export type RefineNotice = {
  kind: "success" | "error";
  message: string;
  /** Present while the refine can still be put back. */
  undo?: RefineUndo[];
};

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/** Refine and undo calls plus the feedback line they leave behind. */
export function useRefine() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<RefineNotice | null>(null);

  async function refine(items: { id: string; quantity: number | null }[]) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await refineLotsAction(items);
      if (result.ok) {
        setNotice({ kind: "success", message: result.message, undo: result.undo });
      } else {
        setNotice({ kind: "error", message: result.error, undo: result.undo });
      }
      if (result.ok || result.undo) router.refresh();
    } catch {
      setNotice({ kind: "error", message: "Could not refine. Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    const steps = notice?.undo;
    if (!steps) return;
    setBusy(true);
    try {
      const result = await undoRefineAction(steps);
      setNotice(
        result.ok
          ? { kind: "success", message: "Undid the refine." }
          : { kind: "error", message: result.error },
      );
      router.refresh();
    } catch {
      setNotice({ kind: "error", message: "Could not undo. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return { busy, notice, refine, undo, dismiss: () => setNotice(null) };
}

/** Outcome of the last refine with an Undo button. */
export function RefineNoticeBar({
  notice,
  busy,
  onUndo,
  onDismiss,
}: {
  notice: RefineNotice | null;
  busy: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      className={`refine-notice refine-notice-${notice.kind}`}
      role={notice.kind === "error" ? "alert" : "status"}
      data-testid="refine-notice"
    >
      <span>{notice.message}</span>
      {notice.undo ? (
        <button
          type="button"
          className="btn-secondary"
          data-testid="refine-undo"
          disabled={busy}
          onClick={onUndo}
        >
          Undo
        </button>
      ) : null}
      <button
        type="button"
        className="btn-ghost"
        aria-label="Dismiss"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}

/** Mark an unrefined lot refined: all of it in one click, or part of it. */
export function RefineLotButton({
  lot,
  busy,
  onRefine,
}: {
  lot: MiningEntry;
  busy: boolean;
  onRefine: (items: { id: string; quantity: number | null }[]) => void;
}) {
  const [partial, setPartial] = useState(false);
  const [amount, setAmount] = useState("");

  if (!canRefine(lot)) return null;
  const parsed = Number(amount);
  const valid =
    amount.trim() !== "" && Number.isFinite(parsed) && parsed > 0 && parsed <= lot.quantity;

  if (partial) {
    return (
      <form
        className="refine-partial"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          onRefine([{ id: lot.id, quantity: parsed >= lot.quantity ? null : parsed }]);
          setPartial(false);
          setAmount("");
        }}
      >
        <input
          type="number"
          step="any"
          min="0.001"
          max={lot.quantity}
          value={amount}
          autoFocus
          onChange={(event) => setAmount(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setPartial(false);
          }}
          placeholder={`of ${formatQty(lot.quantity)}`}
          aria-label={`SCU of ${lot.material_name} to refine, up to ${formatQty(lot.quantity)}`}
          data-testid="refine-amount"
        />
        <button
          type="submit"
          className="btn-secondary"
          disabled={busy || !valid}
          data-testid="refine-confirm"
        >
          Refine
        </button>
        <button type="button" className="btn-ghost" onClick={() => setPartial(false)}>
          Cancel
        </button>
      </form>
    );
  }

  return (
    <span className="refine-actions">
      <button
        type="button"
        className="btn-secondary"
        disabled={busy}
        data-testid="refine-lot"
        title={`Mark all ${formatQty(lot.quantity)} SCU of ${lot.material_name} as refined`}
        onClick={() => onRefine([{ id: lot.id, quantity: null }])}
      >
        Refine
      </button>
      {lot.quantity > 0.001 ? (
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          data-testid="refine-part"
          title="Refine only part of this lot"
          onClick={() => setPartial(true)}
        >
          Part…
        </button>
      ) : null}
    </span>
  );
}
