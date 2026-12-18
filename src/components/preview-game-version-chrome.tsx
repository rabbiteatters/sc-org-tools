"use client";

import { useEffect, useState, useTransition } from "react";
import { GameVersionBadge } from "./game-version-badge";
import type {
  GamePatchEvent,
  InventorySnapshotLine,
  LiveGameVersion,
} from "@/lib/game-version-types";
import {
  FALLBACK_LIVE_VERSION,
  FALLBACK_SHORT_VERSION,
} from "@/lib/game-version-fallback";
import {
  applyPreviewPatch,
  dismissPreviewPatch,
  getPreviewGameVersionStatus,
} from "@/preview/game-version";

function fallbackLive(): LiveGameVersion {
  return {
    version: FALLBACK_LIVE_VERSION,
    shortVersion: FALLBACK_SHORT_VERSION,
    channel: "live",
    source: "fallback",
    fetchedAt: new Date(0).toISOString(),
    statusMessage: `Bundled fallback (${FALLBACK_LIVE_VERSION}).`,
  };
}

function wipeLabel(event: GamePatchEvent): string {
  if (event.wipe === true) {
    return event.wipeConfidence === "heuristic"
      ? "Wipe likely (major version)"
      : "Wipe";
  }
  if (event.wipe === false) return "No wipe";
  return "Wipe unknown";
}

/** Client chrome for static preview: live version + localStorage patch flow. */
export function PreviewGameVersionChrome({
  placement,
}: {
  placement: "banner" | "footer";
}) {
  const [live, setLive] = useState<LiveGameVersion>(fallbackLive);
  const [pending, setPending] = useState<GamePatchEvent | null>(null);
  const [snapshot, setSnapshot] = useState<InventorySnapshotLine[]>([]);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [wipe, setWipe] = useState<boolean | null>(null);
  const [homeAfter, setHomeAfter] = useState("");
  const [clearWiped, setClearWiped] = useState(false);
  const [showLost, setShowLost] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingUi, startTransition] = useTransition();

  function refresh() {
    startTransition(async () => {
      try {
        const status = await getPreviewGameVersionStatus();
        setLive(status.live);
        setPending(status.pending);
        setSnapshot(status.inventorySnapshot);
        setUpdateAvailable(status.updateAvailable);
        if (status.pending) {
          setWipe(status.pending.wipe);
          setHomeAfter(status.pending.homeAfter ?? "");
        }
      } catch {
        setLive(fallbackLive());
        setPending(null);
        setUpdateAvailable(false);
      }
    });
  }

  useEffect(() => {
    refresh();
  }, []);

  if (placement === "footer") {
    return (
      <GameVersionBadge live={live} updateAvailable={updateAvailable} />
    );
  }

  if (!updateAvailable || !pending) return null;

  const lostCount = wipe ? snapshot.length : 0;

  return (
    <aside
      className="patch-update-banner"
      data-testid="patch-update-banner"
      role="status"
    >
      <div className="patch-update-banner-main">
        <p className="patch-update-banner-title">
          New Star Citizen patch: <strong>{pending.toVersion}</strong>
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
            {homeAfter.trim() || pending.homeChanged
              ? `Home location → ${homeAfter.trim() || pending.homeAfter || "set below"}`
              : pending.homeBefore
                ? `Home location unchanged (${pending.homeBefore})`
                : "Home location: none set in demo data"}
          </li>
          <li data-testid="patch-signal-lost">
            {wipe === true
              ? lostCount > 0
                ? `${lostCount} tracked line${lostCount === 1 ? "" : "s"} at risk / lost`
                : "No tracked inventory to lose"
              : wipe === false
                ? "Lost inventory: none expected (no wipe)"
                : snapshot.length > 0
                  ? `${snapshot.length} tracked line${snapshot.length === 1 ? "" : "s"} snapshotted — confirm wipe`
                  : "No tracked inventory snapshotted"}
          </li>
        </ul>
        {pending.notes ? (
          <p className="patch-update-notes">{pending.notes}</p>
        ) : null}
        <p className="patch-update-notes">
          Preview stores acknowledgement in this browser only (not shared).
        </p>
      </div>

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
          <span>Clear wiped inventory from this browser</span>
        </label>
        <div className="patch-update-buttons">
          <button
            type="button"
            className="btn-primary"
            data-testid="patch-apply"
            disabled={pendingUi}
            onClick={() => {
              const result = applyPreviewPatch(pending.toVersion, {
                wipe,
                homeAfter: homeAfter.trim() || null,
                clearWipedInventory: clearWiped && wipe === true,
              });
              setMessage(
                `Acknowledged ${pending.toVersion}. Moved ${result.itemsMoved}; lost report ${result.lostItemCount}.`,
              );
              refresh();
            }}
          >
            Apply patch checks
          </button>
          <button
            type="button"
            className="btn-ghost"
            data-testid="patch-dismiss"
            disabled={pendingUi}
            onClick={() => {
              dismissPreviewPatch(pending.toVersion);
              setMessage(`Dismissed patch notice for ${pending.toVersion}.`);
              refresh();
            }}
          >
            Dismiss
          </button>
          {snapshot.length > 0 ? (
            <button
              type="button"
              className="btn-ghost"
              data-testid="patch-toggle-lost"
              disabled={pendingUi}
              onClick={() => setShowLost((value) => !value)}
            >
              {showLost ? "Hide inventory list" : "Show inventory list"}
            </button>
          ) : null}
        </div>
      </div>

      {showLost && snapshot.length > 0 ? (
        <div className="patch-lost-list" data-testid="patch-lost-list">
          <p className="patch-lost-list-title">
            Inventory snapshot ({snapshot.length})
          </p>
          <ul>
            {snapshot.slice(0, 40).map((line) => (
              <li key={`${line.kind}-${line.id}`}>
                {line.name} × {line.quantity}
                {line.location ? ` @ ${line.location}` : ""}
                {line.kind === "stock" ? " (stock)" : ""}
              </li>
            ))}
            {snapshot.length > 40 ? (
              <li>…and {snapshot.length - 40} more</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {message ? (
        <p className="form-notice" role="status">
          {message}
        </p>
      ) : null}
    </aside>
  );
}
