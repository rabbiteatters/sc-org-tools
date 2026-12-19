"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { redeemBetaCodeAction, requestBetaRenewAction } from "@/app/beta-actions";
import { useNoticeToast } from "@/components/notice-toast";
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
  revoked = false,
  renewRequested = false,
}: {
  open: boolean;
  onClose?: () => void;
  mode: Mode;
  autoFocus?: boolean;
  revoked?: boolean;
  renewRequested?: boolean;
}) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [renewSent, setRenewSent] = useState(renewRequested);

  useEffect(() => {
    if (!open) return;
    setRenewSent(renewRequested);
    if (autoFocus && mode === "signed-in") {
      const t = window.setTimeout(() => inputRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
  }, [open, autoFocus, mode, renewRequested]);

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
          {revoked ? "Revoked" : "You don’t have access to the beta build."}
        </p>
        <p className="form-hint" data-testid="beta-denied-hint">
          {revoked
            ? "The invite you used is no longer valid. Request a renew, or enter a new code below."
            : `Ask an admin for an invite link or code, then enter it below${
                mode === "guest" ? " after signing in with Discord" : ""
              }.`}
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
          <>
            {revoked ? (
              renewSent ? (
                <p className="form-hint" data-testid="beta-denied-renew-pending">
                  Renew requested. Waiting for the app owner.
                </p>
              ) : (
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={pending}
                    data-testid="beta-denied-request-renew"
                    onClick={() => {
                      startTransition(async () => {
                        const result = await requestBetaRenewAction();
                        if (!result.ok) {
                          showNotice({
                            kind: "error",
                            text: result.error,
                            testId: "beta-denied-redeem-error",
                          });
                          return;
                        }
                        setRenewSent(true);
                        showNotice({
                          kind: "ok",
                          text: result.notice,
                          testId: "beta-denied-redeem-ok",
                        });
                        notifyAuthChanged();
                        router.refresh();
                      });
                    }}
                  >
                    Request renew
                  </button>
                </div>
              )
            ) : null}
          <form
            className="beta-access-form"
            data-testid="beta-denied-redeem-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              startTransition(async () => {
                const result = await redeemBetaCodeAction(data);
                if (!result.ok) {
                  showNotice({
                    kind: "error",
                    text: result.error,
                    testId: "beta-denied-redeem-error",
                  });
                  return;
                }
                showNotice({
                  kind: "ok",
                  text: result.notice,
                  testId: "beta-denied-redeem-ok",
                });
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
          </>
        )}
      </div>
    </div>
  );
}

/** Auto-opens the denied dialog on the beta lock screen. */
export function BetaAccessDeniedPopup({
  mode,
  revoked = false,
  renewRequested = false,
}: {
  mode: Mode;
  revoked?: boolean;
  renewRequested?: boolean;
}) {
  const [open, setOpen] = useState(true);
  return (
    <BetaAccessDeniedDialog
      open={open}
      mode={mode}
      revoked={revoked}
      renewRequested={renewRequested}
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
  revoked = false,
  renewRequested = false,
}: {
  className?: string;
  children?: React.ReactNode;
  revoked?: boolean;
  renewRequested?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className ?? "btn-secondary settings-choice"}
        data-testid="settings-channel-beta-locked"
        title={revoked ? "Beta access revoked" : "Beta requires an invite"}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      <BetaAccessDeniedDialog
        open={open}
        mode="signed-in"
        revoked={revoked}
        renewRequested={renewRequested}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
