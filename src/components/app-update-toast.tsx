"use client";

import { useEffect, useState } from "react";
import { buildSha } from "@/lib/build-info";
import { hrefPath } from "@/lib/channel";

const POLL_MS = 60_000;
const DISMISS_KEY = "sc-org-dismissed-build-sha";

type BuildPayload = {
  sha?: string;
  channel?: string;
};

function readDismissed(): string {
  try {
    return sessionStorage.getItem(DISMISS_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function writeDismissed(sha: string) {
  try {
    sessionStorage.setItem(DISMISS_KEY, sha);
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Top-right toast when the live tip SHA differs from this page's baked build.
 * Reload picks up the new assets; dismiss hides until another tip lands.
 */
export function AppUpdateToast() {
  const localSha = buildSha();
  const [remoteSha, setRemoteSha] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(Boolean(readDismissed()));
  }, []);

  useEffect(() => {
    if (!localSha || localSha === "unknown") return;

    let cancelled = false;

    async function check() {
      try {
        const response = await fetch(hrefPath("/api/build"), {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;
        const body = (await response.json()) as BuildPayload;
        const sha = (body.sha ?? "").trim().slice(0, 7);
        if (!sha || sha === "unknown" || cancelled) return;
        setRemoteSha(sha);
        if (sha !== localSha && readDismissed() !== sha) {
          setDismissed(false);
        }
      } catch {
        /* offline / transient — ignore */
      }
    }

    void check();
    const timer = window.setInterval(() => void check(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [localSha]);

  const show =
    Boolean(remoteSha) &&
    remoteSha !== localSha &&
    remoteSha !== "unknown" &&
    localSha !== "unknown" &&
    !dismissed;

  if (!show || !remoteSha) return null;

  return (
    <aside
      className="app-update-toast"
      data-testid="app-update-toast"
      data-local-sha={localSha}
      data-remote-sha={remoteSha}
      role="status"
      aria-live="polite"
    >
      <div className="app-update-toast-copy">
        <p className="app-update-toast-title">New version available</p>
        <p className="app-update-toast-meta">
          <code>{localSha}</code>
          <span aria-hidden="true"> → </span>
          <code>{remoteSha}</code>
        </p>
      </div>
      <div className="app-update-toast-actions">
        <button
          type="button"
          className="btn-primary"
          data-testid="app-update-reload"
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload
        </button>
        <button
          type="button"
          className="btn-secondary"
          data-testid="app-update-dismiss"
          onClick={() => {
            writeDismissed(remoteSha);
            setDismissed(true);
          }}
        >
          Dismiss
        </button>
      </div>
    </aside>
  );
}
