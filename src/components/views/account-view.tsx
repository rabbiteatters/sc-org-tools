"use client";

import { useEffect, useState, useTransition } from "react";
import {
  logoutAction,
  recheckOrgAction,
  startHandleClaimAction,
  unlinkHandleAction,
  verifyHandleAction,
  type ActionResult,
} from "@/app/account-actions";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import type { AccountState, AccountView as Account } from "@/lib/auth/account-types";
import { displayName } from "@/lib/auth/display-name";
import { paths } from "@/lib/app-paths";
import { useRouter } from "@/lib/use-router";

const ORG_STATUS_LABEL = {
  member: "Org member",
  not_member: "Not in org",
  hidden: "Redacted on RSI",
  not_found: "Handle not found",
} as const;

function formatWhen(iso: string | null): string {
  if (!iso) return "never";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "unknown"
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function useAccountAction(onRefresh?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  function run(task: () => Promise<ActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      if (onRefresh) onRefresh();
      else router.refresh();
    });
  }
  return { pending, message, run };
}

function Avatar({ account }: { account: Account }) {
  const name = displayName({
    rsiHandle: account.rsiHandle,
    fallback: account.globalName ?? account.username,
  });
  if (account.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="account-avatar large" src={account.avatarUrl} alt="" width={40} height={40} />;
  }
  return (
    <span className="account-avatar large account-avatar-fallback" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function OrgStatusBadge({ account, orgSid }: { account: Account; orgSid: string | null }) {
  if (!orgSid) {
    return (
      <span
        className={account.handleVerified ? "badge badge-accent" : "badge"}
        data-testid="org-status"
      >
        {account.handleVerified ? "Handle verified" : "No org configured"}
      </span>
    );
  }
  if (!account.orgStatus) {
    return (
      <span className="badge badge-warning" data-testid="org-status">
        Not checked
      </span>
    );
  }
  const member = account.orgStatus === "member";
  return (
    <span className={member ? "badge badge-accent" : "badge badge-warning"} data-testid="org-status">
      {ORG_STATUS_LABEL[account.orgStatus]}
      {member && account.orgRank ? ` · ${account.orgRank}` : ""}
    </span>
  );
}

function HandleSection({
  account,
  orgSid: orgSidProp,
  orgsLoading = false,
  orgsError = null,
  onRefresh,
}: {
  account: Account;
  orgSid: string | null;
  orgsLoading?: boolean;
  orgsError?: string | null;
  onRefresh?: () => void;
}) {
  const { pending, message, run } = useAccountAction(onRefresh);
  const [copied, setCopied] = useState(false);
  const [orgSid, setOrgSid] = useState(orgSidProp ?? "");

  useEffect(() => {
    if (orgSidProp) setOrgSid(orgSidProp);
  }, [orgSidProp]);

  if (account.handleVerified && account.rsiHandle) {
    const orgs = account.orgs ?? [];
    return (
      <div className="account-block" data-testid="handle-verified">
        <dl className="account-facts">
          <div>
            <dt>Verified RSI handle</dt>
            <dd data-testid="verified-rsi-handle">
              <strong className="account-rsi-handle">{account.rsiHandle}</strong>{" "}
              <span className="badge badge-accent">Verified</span>
            </dd>
          </div>
          <div>
            <dt>App org check</dt>
            <dd>
              <OrgStatusBadge account={account} orgSid={orgSid || null} />
              {account.orgStale && account.orgStatus ? (
                <span className="badge badge-warning">Re-check needed</span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>Last checked</dt>
            <dd>{formatWhen(account.orgCheckedAt)}</dd>
          </div>
        </dl>
        <div className="account-orgs" data-testid="account-org-list">
          <h3 className="account-orgs-title">Organisations</h3>
          {orgs.length === 0 ? (
            <p className="form-hint" data-testid="account-orgs-empty">
              {orgsLoading
                ? "Loading organisations from RSI…"
                : orgsError
                  ? orgsError
                  : `No public organisations listed on RSI yet${
                      orgSid ? ` (app is set up for ${orgSid})` : ""
                    }.`}
            </p>
          ) : (
            <ul className="account-org-list">
              {orgs.map((org) => (
                <li
                  key={org.sid}
                  className={
                    org.configured ? "account-org" : "account-org account-org-muted"
                  }
                  data-configured={org.configured ? "true" : "false"}
                  data-testid={`account-org-${org.sid}`}
                  title={
                    org.configured
                      ? "Set up for this app"
                      : "Not set up for this app"
                  }
                >
                  <span className="account-org-name">
                    {org.name ?? org.sid}
                    {org.main ? (
                      <span className="badge">Main</span>
                    ) : null}
                    {org.configured ? (
                      <span className="badge badge-accent">App org</span>
                    ) : (
                      <span className="badge">Not set up</span>
                    )}
                  </span>
                  <span className="account-org-meta">
                    <span className="account-org-sid">{org.sid}</span>
                    {org.rank ? <span className="account-org-rank">{org.rank}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="btn-secondary"
            data-testid="recheck-org"
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              if (orgSid) data.set("orgSid", orgSid);
              run(() => recheckOrgAction(data));
            }}
          >
            {pending ? "Working…" : "Re-check org"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            data-testid="unlink-handle"
            disabled={pending}
            onClick={() => run(() => unlinkHandleAction())}
          >
            Unlink handle
          </button>
        </div>
        {message ? (
          <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
            {message.text}
          </p>
        ) : null}
        {account.orgStatus === "hidden" ? (
          <p className="form-hint">
            RSI hides redacted members, so this cannot be confirmed until your main organization
            is public (RSI account, Settings, Privacy).
          </p>
        ) : null}
      </div>
    );
  }

  const code = account.verificationCode;
  return (
    <div className="account-block">
      <form
        className="entry-form account-handle-form"
        action={(formData) => run(() => startHandleClaimAction(formData))}
      >
        <label className="field">
          <span>RSI handle</span>
          <input
            name="handle"
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,29}"
            defaultValue={account.rsiHandle ?? ""}
            placeholder="Your in-game handle"
            autoComplete="off"
            data-testid="handle-input"
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={pending} data-testid="get-code">
            {code ? "Issue a new code" : "Get verification code"}
          </button>
        </div>
      </form>
      {code ? (
        <div className="account-code" data-testid="code-box">
          <p>
            Paste this one-time code anywhere in the <strong>Bio</strong> of your{" "}
            <a
              href={`https://robertsspaceindustries.com/account/profile`}
              target="_blank"
              rel="noreferrer"
            >
              RSI profile
            </a>
            , save it, then verify. You can remove it afterwards.
          </p>
          <div className="account-code-row">
            <code data-testid="verification-code">{code}</code>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(code).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn-primary"
              data-testid="verify-handle"
              disabled={pending}
              onClick={() => run(() => verifyHandleAction())}
            >
              {pending ? "Checking RSI…" : `Verify ${account.rsiHandle}`}
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

function SignOut({ onRefresh }: { onRefresh?: () => void }) {
  const { pending, run } = useAccountAction(onRefresh);
  return (
    <button
      type="button"
      className="btn-ghost"
      data-testid="sign-out"
      disabled={pending}
      onClick={() => run(() => logoutAction())}
    >
      Sign out
    </button>
  );
}

export function AccountView({
  state,
  authError,
  onRefresh,
}: {
  state: AccountState;
  authError?: string | null;
  onRefresh?: () => void;
}) {
  const { account, demo = false, orgSid, orgsLoading = false, orgsError = null } = state;
  return (
    <div className="app-shell">
      <SiteNav active="account" />
      <PageHeader
        title="Account"
        description="Your RSI handle is your identity here. Discord is only used to sign in."
      />

      {demo ? (
        <p className="access-note" role="note" data-testid="demo-account-note">
          <span className="badge badge-accent">Demo</span>
          Local preview shows your verified RSI handle as the account name.
          Organisations are read from that handle’s public RSI organisations page.
        </p>
      ) : null}

      {authError ? (
        <p className="form-error" role="alert" data-testid="auth-error">
          {authError}
        </p>
      ) : null}

      {!state.enabled ? (
        <Panel headingId="account-heading" title="Login not configured" narrow>
          <p className="empty-state compact" data-testid="auth-disabled">
            Discord login is off on this server, so storage is open to everyone. Set{" "}
            {state.missing.length ? state.missing.join(", ") : "the Discord env vars"} to turn on
            org membership checks (see the README).
          </p>
        </Panel>
      ) : !account ? (
        <Panel headingId="account-heading" title="Sign in" narrow>
          <p className="panel-lead">
            Discord identifies you
            {state.guildRequired ? " and confirms you are in the org's Discord server" : ""}. Your
            RSI handle is verified separately, with a code in your RSI bio.
          </p>
          <div className="form-actions">
            {demo ? (
              <Link href={paths.landing} className="btn-primary" data-testid="discord-login-page">
                Sign in on landing
              </Link>
            ) : (
              <a
                href={`/api/auth/discord/login?next=${encodeURIComponent("/")}`}
                className="btn-primary"
                data-testid="discord-login-page"
              >
                Sign in with Discord
              </a>
            )}
          </div>
        </Panel>
      ) : (
        <>
          <Panel
            headingId="account-heading"
            title="Identity"
            description="Your public name in this app is your RSI handle."
            narrow
          >
            <div className="account-identity" data-testid="account-identity">
              <Avatar account={account} />
              <div>
                <strong data-testid="account-display-name">
                  {displayName({
                    rsiHandle: account.rsiHandle,
                    fallback: "Add your RSI handle",
                  })}
                </strong>
                {account.handleVerified && account.rsiHandle ? (
                  <span className="account-sub">Verified RSI handle</span>
                ) : account.rsiHandle ? (
                  <span className="account-sub">Pending RSI verification</span>
                ) : (
                  <span className="account-sub">No RSI handle yet</span>
                )}
              </div>
              <SignOut onRefresh={onRefresh} />
            </div>
          </Panel>
          <Panel
            headingId="login-heading"
            title="Login method"
            description="Discord identifies your account; it is not shown as your name."
            narrow
          >
            <div className="account-identity" data-testid="discord-identity">
              <div>
                <strong>{account.globalName ?? account.username}</strong>
                <span className="account-sub">@{account.username} · Discord</span>
              </div>
              {state.guildRequired ? (
                <span className="badge badge-accent">Server member</span>
              ) : (
                <span className="badge">Discord</span>
              )}
            </div>
          </Panel>
          <Panel
            headingId="rsi-heading"
            title="RSI handle and org"
            description={
              demo
                ? "Verify with your RSI handle only. Org membership uses the app’s configured org when available."
                : orgSid
                  ? `After your handle is verified, membership of ${orgSid} is read from the public RSI profile and member list.`
                  : "Verify ownership with your RSI handle. Org membership is checked when ORG_SID is configured."
            }
            narrow
          >
            <HandleSection
              account={account}
              orgSid={orgSid}
              orgsLoading={orgsLoading}
              orgsError={orgsError}
              onRefresh={onRefresh}
            />
          </Panel>
        </>
      )}
    </div>
  );
}
