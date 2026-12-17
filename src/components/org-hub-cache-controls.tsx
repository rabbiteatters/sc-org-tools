"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { reloadOrgHubAction } from "@/app/org-hub-actions";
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

/** Shows hub cache age and a force-reload control (30‑minute cooldown). */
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
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<string | null>(null);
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

  function reload() {
    setMessage(null);
    startTransition(async () => {
      const form = new FormData();
      form.set("orgSid", orgSid);
      const result = await reloadOrgHubAction(form);
      if (!result.ok) {
        setMessage(result.error);
        if (result.reloadAvailableAt) setAvailableAt(result.reloadAvailableAt);
        return;
      }
      setMessage("Reloaded from RSI.");
      setAvailableAt(result.adminBypass ? null : result.fetchedAt + ORG_HUB_TTL_MS);
      router.refresh();
    });
  }

  return (
    <div className="org-hub-cache" data-testid="org-hub-cache">
      <p className="form-hint org-hub-cache-meta" data-testid="org-hub-cache-meta">
        {fetchedAt != null
          ? `Org info & members cached ${formatCachedAgo(fetchedAt, now)}.`
          : "Org info & members not cached yet."}{" "}
        {adminBypass
          ? "As server admin you can force reload anytime."
          : "Force reload at most once every 30 minutes."}
      </p>
      <div className="org-hub-cache-actions">
        <button
          type="button"
          className="btn-ghost"
          data-testid="org-hub-reload"
          disabled={pending || !cooldownDone}
          title={
            adminBypass
              ? "Reload org info and members from RSI (admin bypass)"
              : !cooldownDone && nextAt
                ? `Available in ${formatReloadWait(nextAt, now)}`
                : "Reload org info and members from RSI"
          }
          onClick={reload}
        >
          {pending ? "Reloading…" : "Reload from RSI"}
        </button>
        {!adminBypass && !cooldownDone && nextAt ? (
          <span className="form-hint" data-testid="org-hub-reload-wait">
            Available in {formatReloadWait(nextAt, now)}
          </span>
        ) : null}
      </div>
      {message ? (
        <p className="form-hint" role="status" data-testid="org-hub-reload-status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
