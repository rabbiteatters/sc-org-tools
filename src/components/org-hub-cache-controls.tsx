"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { reloadOrgHubAction } from "@/app/org-hub-actions";
import { useNoticeToast } from "@/components/notice-toast";
import { ORG_HUB_TTL_MS } from "@/lib/org-hub-cache";

function formatCachedAgo(fetchedAt: number, now: number): string {
  const ageMs = Math.max(0, now - fetchedAt);
  const mins = Math.floor(ageMs / 60_000);
  if (mins < 1) return "just now";
  if (mins === 1) return "1 minute ago";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
}

function formatReloadWait(availableAt: number, now: number): string {
  const waitMs = Math.max(0, availableAt - now);
  const mins = Math.max(1, Math.ceil(waitMs / 60_000));
  return mins === 1 ? "1 minute" : `${mins} minutes`;
}

/** Compact sync control for the org hub title row; timer hints live in the hover title. */
export function OrgHubCacheControls({
  orgSid,
  fetchedAt,
  canForceReload,
  reloadAvailableAt,
  adminBypass = false,
}: {
  orgSid: string;
  fetchedAt: number | null;
  canForceReload: boolean;
  reloadAvailableAt: number | null;
  /** App owner may reload anytime (no cooldown). */
  adminBypass?: boolean;
}) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [availableAt, setAvailableAt] = useState<number | null>(reloadAvailableAt);

  useEffect(() => {
    setAvailableAt(reloadAvailableAt);
  }, [reloadAvailableAt]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const cooldownDone =
    adminBypass ||
    canForceReload ||
    (availableAt != null ? now >= availableAt : fetchedAt == null);
  const nextAt =
    availableAt ?? (fetchedAt != null ? fetchedAt + ORG_HUB_TTL_MS : null);

  const cachedLine =
    fetchedAt != null
      ? `Cached ${formatCachedAgo(fetchedAt, now)}.`
      : "Not cached yet.";

  const hoverHint = (() => {
    if (pending) return "Syncing org info and members from RSI…";
    if (adminBypass) {
      return `${cachedLine} Server admin: sync anytime.`;
    }
    if (!cooldownDone && nextAt) {
      return `${cachedLine} Sync available again in ${formatReloadWait(nextAt, now)}.`;
    }
    return `${cachedLine} Sync from RSI (at most once every 30 minutes).`;
  })();

  function reload() {
    startTransition(async () => {
      const form = new FormData();
      form.set("orgSid", orgSid);
      const result = await reloadOrgHubAction(form);
      if (!result.ok) {
        showNotice({
          kind: "error",
          text: result.error,
          testId: "org-hub-reload-status",
        });
        if (result.reloadAvailableAt) setAvailableAt(result.reloadAvailableAt);
        return;
      }
      showNotice({
        kind: "ok",
        text: "Synced from RSI.",
        testId: "org-hub-reload-status",
      });
      setAvailableAt(result.adminBypass ? null : result.fetchedAt + ORG_HUB_TTL_MS);
      router.refresh();
    });
  }

  return (
    <span className="org-hub-sync" data-testid="org-hub-cache">
      <button
        type="button"
        className="org-hub-sync-btn"
        data-testid="org-hub-reload"
        disabled={pending || !cooldownDone}
        title={hoverHint}
        aria-label={hoverHint}
        onClick={reload}
      >
        <span className="org-hub-sync-icon" aria-hidden="true">
          ↻
        </span>
        <span>{pending ? "Syncing…" : "Sync"}</span>
      </button>
    </span>
  );
}
