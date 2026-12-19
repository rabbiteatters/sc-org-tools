"use client";

import { useState, useTransition } from "react";
import {
  approveBetaRenewAction,
  createBetaCodeAction,
  dismissBetaRenewAction,
  redeemBetaCodeAction,
  requestBetaRenewAction,
  revokeBetaCodeAction,
  revokeBetaUserAction,
  type BetaActionResult,
} from "@/app/beta-actions";
import { Panel } from "@/components/panel";
import {
  BETA_ACCESS_DURATION_PRESETS,
  formatAccessDuration,
} from "@/lib/auth/beta-access-duration";
import type {
  BetaAccessGrant,
  BetaInviteCode,
  BetaRenewRequest,
} from "@/lib/auth/beta-access";
import { betaInviteHref } from "@/lib/auth/beta-invite-path";
import { betaHref, isBetaChannel, prodHref } from "@/lib/channel";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { useRouter } from "@/lib/use-router";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "unknown"
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/** Absolute shareable URL for a code (always under `/beta/invite/…`). */
function absoluteInviteUrl(code: string): string {
  const path = betaInviteHref(code);
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

function CopyInviteLinkButton({
  code,
  disabled,
}: {
  code: string;
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary"
      disabled={disabled}
      data-testid="beta-copy-invite-link"
      onClick={() => {
        const url = absoluteInviteUrl(code);
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? "Copied link" : "Copy link"}
    </button>
  );
}

function useBetaAction(onDone?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  const [lastCode, setLastCode] = useState<string | null>(null);
  function run(task: () => Promise<BetaActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      if (result.ok && result.code) setLastCode(result.code);
      notifyAuthChanged();
      onDone?.();
      router.refresh();
    });
  }
  return { pending, message, lastCode, run };
}

/** Redeem + channel link for any signed-in user. */
export function BetaAccessUserPanel({
  betaAccess,
  betaAccessRevoked = false,
  betaRenewRequested = false,
  narrow = true,
}: {
  betaAccess: boolean;
  betaAccessRevoked?: boolean;
  betaRenewRequested?: boolean;
  narrow?: boolean;
}) {
  const { pending, message, run } = useBetaAction();
  const onBeta = isBetaChannel();

  return (
    <Panel
      headingId="beta-access-heading"
      title="Beta channel"
      description="Test builds at /beta. Access is invite-only."
      narrow={narrow}
    >
      <div className="account-block" data-testid="beta-access-user">
        {betaAccess ? (
          <>
            <p className="form-hint" data-testid="beta-access-granted">
              You have beta access.
            </p>
            <div className="form-actions">
              {onBeta ? (
                <a href={prodHref("/")} className="btn-secondary" data-testid="beta-open-stable">
                  Open stable
                </a>
              ) : (
                <a href={betaHref("/")} className="btn-primary" data-testid="beta-open-beta">
                  Open beta
                </a>
              )}
            </div>
          </>
        ) : (
          <>
            {betaAccessRevoked ? (
              <div className="beta-revoked-notice" data-testid="beta-access-revoked">
                <p className="form-error" role="status">
                  Revoked
                </p>
                <p className="form-hint">
                  The invite you used is no longer valid. Request a renew, or redeem a new code.
                </p>
                {betaRenewRequested ? (
                  <p className="form-hint" data-testid="beta-renew-pending">
                    Renew requested. Waiting for the app owner.
                  </p>
                ) : (
                  <div className="form-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={pending}
                      data-testid="beta-request-renew"
                      onClick={() => run(() => requestBetaRenewAction())}
                    >
                      Request renew
                    </button>
                  </div>
                )}
              </div>
            ) : null}
            <form
              className="beta-access-form"
              data-testid="beta-redeem-form"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                run(() => redeemBetaCodeAction(data));
              }}
            >
              <label className="field">
                <span>Invite code</span>
                <input
                  name="code"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="BETA-XXXX-XXXX"
                  required
                  data-testid="beta-redeem-code"
                />
              </label>
              <div className="form-actions">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={pending}
                  data-testid="beta-redeem-submit"
                >
                  Redeem
                </button>
              </div>
            </form>
          </>
        )}
        {message ? (
          <p
            className={message.kind === "ok" ? "form-notice" : "form-error"}
            role="status"
            data-testid="beta-access-message"
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}

/** Owner-only invite code + shareable link management. */
export function BetaAccessOwnerPanel({
  invites,
  grants,
  renewRequests = [],
  narrow = true,
}: {
  invites: BetaInviteCode[];
  grants: BetaAccessGrant[];
  renewRequests?: BetaRenewRequest[];
  narrow?: boolean;
}) {
  const { pending, message, lastCode, run } = useBetaAction();

  return (
    <Panel
      headingId="beta-owner-heading"
      title="Beta invites"
      description="Create codes or copy a shareable /beta/invite/… link. Set how long access lasts after redeem."
      narrow={narrow}
    >
      <div className="account-block" data-testid="beta-access-owner">
        <form
          className="beta-access-form"
          data-testid="beta-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            run(() => createBetaCodeAction(data));
            event.currentTarget.reset();
          }}
        >
          <label className="field">
            <span>Label (optional)</span>
            <input name="label" type="text" placeholder="Friends wave 1" data-testid="beta-create-label" />
          </label>
          <label className="field">
            <span>Custom code (optional)</span>
            <input
              name="code"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="Leave blank to generate"
              data-testid="beta-create-code"
            />
          </label>
          <label className="field">
            <span>Redemptions</span>
            <select name="reusable" defaultValue="1" data-testid="beta-create-reusable">
              <option value="1">Reusable (unlimited)</option>
              <option value="0">One-time</option>
            </select>
          </label>
          <label className="field">
            <span>Access duration</span>
            <select
              name="accessDuration"
              defaultValue=""
              data-testid="beta-create-duration"
            >
              {BETA_ACCESS_DURATION_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          <p className="form-hint" data-testid="beta-create-duration-hint">
            Starts when the invite is redeemed. After it ends, beta is locked again until a new
            invite is used.
          </p>
          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary"
              disabled={pending}
              data-testid="beta-create-submit"
            >
              Create invite
            </button>
          </div>
        </form>

        {message ? (
          <p
            className={message.kind === "ok" ? "form-notice" : "form-error"}
            role="status"
            data-testid="beta-owner-message"
          >
            {message.text}
          </p>
        ) : null}

        {lastCode ? (
          <div className="beta-invite-link-box" data-testid="beta-last-invite-link">
            <span className="form-hint">Shareable link</span>
            <div className="account-code-row">
              <code data-testid="beta-last-invite-url">{absoluteInviteUrl(lastCode)}</code>
              <CopyInviteLinkButton code={lastCode} disabled={pending} />
            </div>
          </div>
        ) : null}

        <h3 className="beta-access-subhead">Codes</h3>
        {invites.length === 0 ? (
          <p className="form-hint" data-testid="beta-codes-empty">
            No invite codes yet.
          </p>
        ) : (
          <ul className="beta-code-list" data-testid="beta-code-list">
            {invites.map((invite) => (
              <li key={invite.id} className="beta-code-row" data-testid="beta-code-row">
                <div>
                  <code data-testid="beta-code-value">{invite.code}</code>
                  {invite.label ? <span className="form-hint"> · {invite.label}</span> : null}
                  <div className="form-hint">
                    {invite.exhausted
                      ? "Exhausted"
                      : invite.maxRedemptions === null
                        ? `Reusable · ${invite.redemptionCount} used`
                        : `${invite.redemptionCount}/${invite.maxRedemptions} used`}
                    {" · "}
                    {formatAccessDuration(invite.accessDurationSeconds)} access
                    {" · "}
                    {formatWhen(invite.createdAt)}
                  </div>
                  {!invite.exhausted ? (
                    <div className="form-hint beta-invite-path" data-testid="beta-invite-path">
                      {betaInviteHref(invite.code)}
                    </div>
                  ) : null}
                </div>
                <div className="beta-code-actions">
                  {!invite.exhausted ? (
                    <CopyInviteLinkButton code={invite.code} disabled={pending} />
                  ) : null}
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={pending}
                    data-testid="beta-revoke-code"
                    onClick={() => {
                      const data = new FormData();
                      data.set("inviteId", invite.id);
                      run(() => revokeBetaCodeAction(data));
                    }}
                  >
                    Revoke
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <h3 className="beta-access-subhead">Renew requests</h3>
        {renewRequests.length === 0 ? (
          <p className="form-hint" data-testid="beta-renew-empty">
            No renew requests.
          </p>
        ) : (
          <ul className="beta-code-list" data-testid="beta-renew-list">
            {renewRequests.map((request) => (
              <li key={request.discordId} className="beta-code-row" data-testid="beta-renew-row">
                <div>
                  <code>{request.discordId}</code>
                  <div className="form-hint">Requested {formatWhen(request.requestedAt)}</div>
                </div>
                <div className="beta-code-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={pending}
                    data-testid="beta-approve-renew"
                    onClick={() => {
                      const data = new FormData();
                      data.set("discordId", request.discordId);
                      run(() => approveBetaRenewAction(data));
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={pending}
                    data-testid="beta-dismiss-renew"
                    onClick={() => {
                      const data = new FormData();
                      data.set("discordId", request.discordId);
                      run(() => dismissBetaRenewAction(data));
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <h3 className="beta-access-subhead">Grants</h3>
        {grants.length === 0 ? (
          <p className="form-hint" data-testid="beta-grants-empty">
            No redeemed grants yet (owner is always allowed).
          </p>
        ) : (
          <ul className="beta-code-list" data-testid="beta-grant-list">
            {grants.map((grant) => (
              <li key={grant.discordId} className="beta-code-row" data-testid="beta-grant-row">
                <div>
                  <code>{grant.discordId}</code>
                  <div className="form-hint">
                    Granted {formatWhen(grant.grantedAt)}
                    {grant.expiresAt
                      ? ` · expires ${formatWhen(grant.expiresAt)}`
                      : " · no expiry"}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  data-testid="beta-revoke-grant"
                  onClick={() => {
                    const data = new FormData();
                    data.set("discordId", grant.discordId);
                    run(() => revokeBetaUserAction(data));
                  }}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
