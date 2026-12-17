"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  applyGamePatchAction,
  dismissGamePatchAction,
} from "@/app/game-version-actions";
import type {
  GamePatchEvent,
  InventorySnapshotLine,
} from "@/lib/game-version-types";

type PatchUpdateBannerProps = {
  pending: GamePatchEvent;
  lostReport: InventorySnapshotLine[] | null;
  canManage: boolean;
};

function wipeLabel(event: GamePatchEvent): string {
  if (event.wipe === true) {
    return event.wipeConfidence === "heuristic"
      ? "Wipe likely (major version)"
      : "Wipe";
  }
  if (event.wipe === false) return "No wipe";
  return "Wipe unknown";
}

export function PatchUpdateBanner({
  pending,
  lostReport,
  canManage,
}: PatchUpdateBannerProps) {
  const router = useRouter();
  const [pendingUi, startTransition] = useTransition();
  const [wipe, setWipe] = useState<boolean | null>(pending.wipe);
  const [homeAfter, setHomeAfter] = useState(pending.homeAfter ?? "");
  const [clearWiped, setClearWiped] = useState(false);
  const [showLost, setShowLost] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lostCount =
    lostReport?.length ??
    (pending.wipe ? pending.lostItemCount : 0);

  function run(action: () => Promise<{ ok: true; notice: string } | { ok: false; error: string }>) {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setMessage(result.notice);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <aside
      className="patch-update-banner"
      data-testid="patch-update-banner"
      role="status"
    >
      <div className="patch-update-banner-main">
        <p className="patch-update-banner-title">
          New Star Citizen patch:{" "}
          <strong>{pending.toVersion}</strong>
          {pending.fromVersion ? (
            <>
              {" "}
              <span className="patch-update-from">
                (was {pending.fromVersion})
              </span>
            </>
          ) : null}
        </p>
        <ul className="patch-update-signals">
          <li data-testid="patch-signal-wipe">{wipeLabel(pending)}</li>
          <li data-testid="patch-signal-home">
            {pending.homeChanged || homeAfter.trim()
              ? `Home location → ${homeAfter.trim() || pending.homeAfter || "set below"}`
              : pending.homeBefore
                ? `Home location unchanged (${pending.homeBefore})`
                : "Home location: no org home set"}
          </li>
          <li data-testid="patch-signal-lost">
            {wipe === true
              ? lostCount > 0
                ? `${lostCount} tracked line${lostCount === 1 ? "" : "s"} at risk / lost`
                : "No tracked inventory to lose"
              : wipe === false
                ? "Lost inventory: none expected (no wipe)"
                : lostCount > 0
                  ? `${lostCount} tracked line${lostCount === 1 ? "" : "s"} snapshotted — confirm wipe`
                  : "No tracked inventory snapshotted"}
          </li>
        </ul>
        {pending.notes ? (
          <p className="patch-update-notes">{pending.notes}</p>
        ) : null}
      </div>

      {canManage ? (
        <div className="patch-update-banner-actions">
          <label className="patch-update-field">
            <span>Wipe?</span>
            <select
              data-testid="patch-wipe-select"
              value={wipe === null ? "unknown" : wipe ? "yes" : "no"}
              disabled={pendingUi}
              onChange={(event) => {
                const value = event.target.value;
                setWipe(value === "unknown" ? null : value === "yes");
              }}
            >
              <option value="unknown">Unknown</option>
              <option value="yes">Yes — wipe</option>
              <option value="no">No wipe</option>
            </select>
          </label>
          <label className="patch-update-field">
            <span>New home</span>
            <input
              data-testid="patch-home-input"
              type="text"
              value={homeAfter}
              disabled={pendingUi}
              placeholder={pending.homeBefore ?? "e.g. New Babbage"}
              onChange={(event) => setHomeAfter(event.target.value)}
            />
          </label>
          <label className="patch-update-check">
            <input
              data-testid="patch-clear-wiped"
              type="checkbox"
              checked={clearWiped}
              disabled={pendingUi || wipe !== true}
              onChange={(event) => setClearWiped(event.target.checked)}
            />
            <span>Clear wiped inventory from tracker</span>
          </label>
          <div className="patch-update-buttons">
            <button
              type="button"
              className="btn-primary"
              data-testid="patch-apply"
              disabled={pendingUi}
              onClick={() =>
                run(() =>
                  applyGamePatchAction(pending.id, {
                    wipe,
                    homeAfter: homeAfter.trim() || null,
                    clearWipedInventory: clearWiped && wipe === true,
                  }),
                )
              }
            >
              Apply patch checks
            </button>
            <button
              type="button"
              className="btn-ghost"
              data-testid="patch-dismiss"
              disabled={pendingUi}
              onClick={() => run(() => dismissGamePatchAction(pending.id))}
            >
              Dismiss
            </button>
            {lostReport && lostReport.length > 0 ? (
              <button
                type="button"
                className="btn-ghost"
                data-testid="patch-toggle-lost"
                disabled={pendingUi}
                onClick={() => setShowLost((value) => !value)}
              >
                {showLost ? "Hide lost list" : "Show lost list"}
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="patch-update-readonly">
          App owner can confirm wipe, move items to a new home, and review lost
          inventory.
        </p>
      )}

      {showLost && lostReport && lostReport.length > 0 ? (
        <div className="patch-lost-list" data-testid="patch-lost-list">
          <p className="patch-lost-list-title">
            Inventory snapshot at detection ({lostReport.length})
          </p>
          <ul>
            {lostReport.slice(0, 40).map((line) => (
              <li key={`${line.kind}-${line.id}`}>
                {line.name} × {line.quantity}
                {line.location ? ` @ ${line.location}` : ""}
                {line.kind === "stock" ? " (stock)" : ""}
              </li>
            ))}
            {lostReport.length > 40 ? (
              <li>…and {lostReport.length - 40} more</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {message ? (
        <p className="form-notice" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </aside>
  );
}
