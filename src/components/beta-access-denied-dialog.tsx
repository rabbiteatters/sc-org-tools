"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { redeemBetaCodeAction } from "@/app/beta-actions";
import { paths } from "@/lib/app-paths";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { hrefPath, prodHref } from "@/lib/channel";
import { useRouter } from "@/lib/use-router";

type Mode = "signed-in" | "guest";

/**
 * Error popup when beta is blocked: ask for an invite code (or sign in first).
 * Used on the beta lock screen and when switching to beta without access.
 */
export function BetaAccessDeniedDialog({
  open,
  onClose,
  mode,
  autoFocus = true,
}: {
  open: boolean;
  onClose?: () => void;
  mode: Mode;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    if (autoFocus && mode === "signed-in") {
      const t = window.setTimeout(() => inputRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
  }, [open, autoFocus, mode]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="beta-denied-backdrop"
      data-testid="beta-access-denied-dialog"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className="beta-denied-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="beta-denied-head">
          <h3 id={titleId} data-testid="beta-denied-title">
            Beta access required
          </h3>
          {onClose ? (
            <button
              type="button"
              className="btn-ghost"
              aria-label="Close"
              data-testid="beta-denied-close"
              onClick={onClose}
            >
              Close
            </button>
          ) : null}
        </div>

        <p className="form-error" role="alert" data-testid="beta-denied-error">
          You don’t have access to the beta build.
        </p>
        <p className="form-hint" data-testid="beta-denied-hint">
          Ask an admin for an invite link or code, then enter it below
          {mode === "guest" ? " after signing in with Discord" : ""}.
        </p>

        {mode === "guest" ? (
          <div className="form-actions" data-testid="beta-denied-guest-actions">
            <a
              href={hrefPath(paths.discordLogin(paths.landing))}
              className="btn-primary"
              data-testid="beta-denied-sign-in"
            >
              Sign in with Discord
            </a>
            <a href={prodHref("/")} className="btn-secondary" data-testid="beta-denied-stable">
              Open stable
            </a>
          </div>
        ) : (
          <form
            className="beta-access-form"
            data-testid="beta-denied-redeem-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              setError(null);
              setNotice(null);
              startTransition(async () => {
                const result = await redeemBetaCodeAction(data);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setNotice(result.notice);
                notifyAuthChanged();
                router.refresh();
                // Stay on beta — refresh should lift the gate after grant.
                window.setTimeout(() => {
                  window.location.assign(hrefPath(paths.home));
                }, 400);
              });
            }}
          >
            <label className="field">
              <span>Invite code</span>
              <input
                ref={inputRef}
                name="code"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="BETA-XXXX-XXXX"
                required
                data-testid="beta-denied-code"
              />
            </label>
            {error ? (
              <p className="form-error" role="alert" data-testid="beta-denied-redeem-error">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p className="form-notice" role="status" data-testid="beta-denied-redeem-ok">
                {notice}
              </p>
            ) : null}
            <div className="form-actions">
              <button
                type="submit"
                className="btn-primary"
                disabled={pending}
                data-testid="beta-denied-redeem"
              >
                {pending ? "Redeeming…" : "Redeem invite code"}
              </button>
              <a href={prodHref("/")} className="btn-secondary" data-testid="beta-denied-stable">
                Open stable
              </a>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/** Auto-opens the denied dialog on the beta lock screen. */
export function BetaAccessDeniedPopup({ mode }: { mode: Mode }) {
  const [open, setOpen] = useState(true);
  return (
    <BetaAccessDeniedDialog
      open={open}
      mode={mode}
      onClose={() => setOpen(false)}
    />
  );
}

/**
 * Settings / channel control: clicking Beta without access opens the invite popup
 * instead of navigating into a locked beta session.
 */
export function BetaAccessPromptButton({
  className,
  children = "Beta",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className ?? "btn-secondary settings-choice"}
        data-testid="settings-channel-beta-locked"
        title="Beta requires an invite"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      <BetaAccessDeniedDialog
        open={open}
        mode="signed-in"
        onClose={() => setOpen(false)}
      />
    </>
  );
}
