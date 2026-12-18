"use client";

import { useState, useTransition } from "react";
import {
  createBetaCodeAction,
  redeemBetaCodeAction,
  revokeBetaCodeAction,
  revokeBetaUserAction,
  type BetaActionResult,
} from "@/app/beta-actions";
import { Panel } from "@/components/panel";
import type { BetaAccessGrant, BetaInviteCode } from "@/lib/auth/beta-access";
import { betaHref, isBetaChannel, prodHref } from "@/lib/channel";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { useRouter } from "@/lib/use-router";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "unknown"
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function useBetaAction(onDone?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  function run(task: () => Promise<BetaActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      notifyAuthChanged();
      onDone?.();
      router.refresh();
    });
  }
  return { pending, message, run };
}

/** Redeem + channel link for any signed-in user. */
export function BetaAccessUserPanel({
  betaAccess,
  narrow = true,
}: {
  betaAccess: boolean;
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

/** Owner-only invite code management. */
export function BetaAccessOwnerPanel({
  invites,
  grants,
  narrow = true,
}: {
  invites: BetaInviteCode[];
  grants: BetaAccessGrant[];
  narrow?: boolean;
}) {
  const { pending, message, run } = useBetaAction();

  return (
    <Panel
      headingId="beta-owner-heading"
      title="Beta invites"
      description="Create codes for testers. Revoke a code or a grant anytime."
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
          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary"
              disabled={pending}
              data-testid="beta-create-submit"
            >
              Create code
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
                    {invite.revokedAt
                      ? "Revoked"
                      : invite.exhausted
                        ? "Exhausted"
                        : invite.maxRedemptions === null
                          ? `Reusable · ${invite.redemptionCount} used`
                          : `${invite.redemptionCount}/${invite.maxRedemptions} used`}
                    {" · "}
                    {formatWhen(invite.createdAt)}
                  </div>
                </div>
                {!invite.revokedAt ? (
                  <button
                    type="button"
                    className="btn-ghost"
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
                ) : null}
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
                  <div className="form-hint">{formatWhen(grant.grantedAt)}</div>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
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
