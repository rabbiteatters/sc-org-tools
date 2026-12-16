"use client";

import { useEffect, useState, useTransition } from "react";
import {
  initOrgAction,
  logoutAction,
  recheckOrgAction,
  saveRankPermissionsAction,
  selectOrgAction,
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
import type { RankPermissionRow } from "@/lib/auth/org-permissions";
import { displayName } from "@/lib/auth/display-name";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { orgPath, paths } from "@/lib/app-paths";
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
      notifyAuthChanged();
      if (onRefresh) onRefresh();
      else router.refresh();
    });
  }
  return { pending, message, setMessage, run };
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
  if (!account.orgStatus) {
    return (
      <span
        className={account.handleVerified ? "badge badge-accent" : "badge"}
        data-testid="org-status"
      >
        {account.handleVerified
          ? orgSid
            ? "Not checked"
            : "Handle verified"
          : "No org configured"}
      </span>
    );
  }
  const member = account.orgStatus === "member";
  return (
    <span className={member ? "badge badge-accent" : "badge badge-warning"} data-testid="org-status">
      {orgSid ? ORG_STATUS_LABEL[account.orgStatus] : member ? "Orgs loaded" : ORG_STATUS_LABEL[account.orgStatus]}
      {member && account.orgRank ? ` · ${account.orgRank}` : ""}
    </span>
  );
}

function RankPermissionsEditor({
  account,
  pending,
  onSave,
}: {
  account: Account;
  pending: boolean;
  onSave: (ranks: RankPermissionRow[]) => void;
}) {
  const [rows, setRows] = useState<RankPermissionRow[]>(account.rankPermissions ?? []);

  useEffect(() => {
    setRows(account.rankPermissions ?? []);
  }, [account.rankPermissions]);

  if (!account.canManageRanks || !rows.length) return null;

  function toggle(rank: string, key: keyof RankPermissionRow) {
    if (key === "rank") return;
    setRows((prev) =>
      prev.map((row) => (row.rank === rank ? { ...row, [key]: !row[key] } : row)),
    );
  }

  return (
    <div className="account-ranks" data-testid="rank-permissions">
      <h3 className="account-orgs-title">Rank permissions</h3>
      <p className="form-hint">
        Leaders can decide what each RSI rank may do in this app. At least one rank must keep
        “manage ranks”.
      </p>
      <div className="account-rank-table-wrap">
        <table className="account-rank-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Storage</th>
              <th>Crafts</th>
              <th>Rep</th>
              <th>Members</th>
              <th>Manage ranks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.rank} data-testid={`rank-row-${row.rank}`}>
                <td>{row.rank}</td>
                {(
                  [
                    ["canManageStorage", "Storage"],
                    ["canManageCrafts", "Crafts"],
                    ["canManageRep", "Rep"],
                    ["canViewMembers", "Members"],
                    ["canManageRanks", "Manage ranks"],
                  ] as const
                ).map(([key]) => (
                  <td key={key}>
                    <label className="account-rank-check">
                      <input
                        type="checkbox"
                        checked={row[key]}
                        disabled={pending}
                        onChange={() => toggle(row.rank, key)}
                        aria-label={`${row.rank} ${key}`}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="btn-secondary"
          data-testid="save-rank-permissions"
          disabled={pending}
          onClick={() => onSave(rows)}
        >
          {pending ? "Saving…" : "Save rank permissions"}
        </button>
      </div>
    </div>
  );
}

/** Org membership list, default org, init, ranks — also used on `/org`. */
export function HandleSection({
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
  const [orgSid, setOrgSid] = useState(orgSidProp ?? account.selectedOrgSid ?? "");

  useEffect(() => {
    const next = orgSidProp ?? account.selectedOrgSid ?? "";
    setOrgSid(next);
  }, [orgSidProp, account.selectedOrgSid]);

  if (account.handleVerified && account.rsiHandle) {
    const orgs = account.orgs ?? [];
    const selectedInitialized = Boolean(account.selectedOrgInitialized);
    const activeOrg =
      orgs.find((org) => orgSid && org.sid.toUpperCase() === orgSid.toUpperCase()) ?? null;

    return (
      <div className="account-block" data-testid="handle-verified">
        <dl className="account-facts">
          <div>
            <dt>Active organisation</dt>
            <dd data-testid="active-org">
              {orgSid ? (
                <>
                  <strong>{activeOrg?.name ?? orgSid}</strong>
                  <span className="account-org-sid">{orgSid}</span>
                  <span className="badge badge-accent">Default</span>
                  {selectedInitialized ? (
                    <span className="badge badge-accent" data-testid="org-initialized-badge">
                      Set up
                      {account.selectedOrgMemberCount != null
                        ? ` · ${account.selectedOrgMemberCount} members`
                        : ""}
                    </span>
                  ) : (
                    <span className="badge" data-testid="org-not-initialized-badge">
                      Not set up
                    </span>
                  )}
                </>
              ) : (
                <span data-testid="active-org-personal">Personal (no default org)</span>
              )}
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
            <dd data-testid="org-last-checked">{formatWhen(account.orgCheckedAt)}</dd>
          </div>
        </dl>

        {/* Keep a hidden select so existing e2e can drive default-org changes. */}
        <label className="sr-only">
          Organisation
          <select
            className="account-org-select"
            data-testid="org-select"
            value={orgSid}
            disabled={pending || orgs.length === 0}
            onChange={(event) => {
              const next = event.target.value;
              setOrgSid(next);
              const data = new FormData();
              data.set("orgSid", next);
              run(() => selectOrgAction(data));
            }}
          >
            <option value="">Personal (no org)</option>
            {orgs.map((org) => (
              <option key={org.sid} value={org.sid}>
                {org.name ?? org.sid}
              </option>
            ))}
          </select>
        </label>

        <div className="account-orgs" data-testid="account-org-list">
          <h3 className="account-orgs-title">Organisations</h3>
          {orgs.length === 0 ? (
            <p className="form-hint" data-testid="account-orgs-empty">
              {orgsLoading
                ? "Loading organisations from RSI…"
                : orgsError
                  ? orgsError
                  : `No public organisations listed on RSI yet${
                      orgSid ? ` (active org ${orgSid})` : ""
                    }.`}
            </p>
          ) : (
            <ul className="account-org-list">
              {orgs.map((org) => {
                const selected = orgSid.toUpperCase() === org.sid.toUpperCase();
                return (
                  <li
                    key={org.sid}
                    className={
                      org.configured ? "account-org" : "account-org account-org-muted"
                    }
                    data-configured={org.configured ? "true" : "false"}
                    data-selected={selected ? "true" : "false"}
                    data-testid={`account-org-${org.sid}`}
                    title={
                      org.configured
                        ? "Set up for this app"
                        : "Not set up for this app"
                    }
                  >
                    <div className="account-org-row">
                      <Link
                        href={orgPath(org.sid, "org")}
                        className="account-org-link"
                        data-testid={`account-org-link-${org.sid}`}
                      >
                        <span className="account-org-name">
                          {org.name ?? org.sid}
                          {org.main ? <span className="badge">Main</span> : null}
                          {selected ? (
                            <span className="badge badge-accent">Default</span>
                          ) : null}
                          {org.configured ? (
                            <span className="badge badge-accent">App org</span>
                          ) : (
                            <span className="badge">Not set up</span>
                          )}
                        </span>
                        <span className="account-org-meta">
                          <span className="account-org-sid">{org.sid}</span>
                          {org.rank ? (
                            <span className="account-org-rank">{org.rank}</span>
                          ) : null}
                        </span>
                      </Link>
                      {!selected ? (
                        <button
                          type="button"
                          className="btn-secondary"
                          data-testid={`set-default-org-${org.sid}`}
                          disabled={pending}
                          onClick={() => {
                            setOrgSid(org.sid);
                            const data = new FormData();
                            data.set("orgSid", org.sid);
                            run(() => selectOrgAction(data));
                          }}
                        >
                          Set as default
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="form-actions">
          {orgSid && !selectedInitialized ? (
            <button
              type="button"
              className="btn-primary"
              data-testid="init-org"
              disabled={pending || !account.orgMember}
              onClick={() => {
                const data = new FormData();
                data.set("orgSid", orgSid);
                run(() => initOrgAction(data));
              }}
            >
              {pending ? "Working…" : `Initialize ${orgSid}`}
            </button>
          ) : null}
          {orgSid ? (
            <button
              type="button"
              className="btn-ghost"
              data-testid="clear-default-org"
              disabled={pending}
              onClick={() => {
                setOrgSid("");
                const data = new FormData();
                data.set("orgSid", "");
                run(() => selectOrgAction(data));
              }}
            >
              Use personal
            </button>
          ) : null}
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
        </div>
        <RankPermissionsEditor
          account={account}
          pending={pending}
          onSave={(ranks) => {
            const data = new FormData();
            data.set("ranks", JSON.stringify(ranks));
            run(() => saveRankPermissionsAction(data));
          }}
        />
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
  const { pending, run } = useAccountAction(onRefresh);

  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader
        title="Profile"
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
            RSI handle is verified separately, with a code in the RSI bio.
          </p>
          <div className="form-actions">
            {demo ? (
              <Link href={paths.landing} className="btn-primary" data-testid="discord-login-page">
                Sign in on landing
              </Link>
            ) : (
              <a
                href={`/api/auth/discord/login?next=${encodeURIComponent(paths.profile)}`}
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
            description="One place for your RSI handle and Discord login."
            narrow
          >
            <div className="account-identity" data-testid="account-identity">
              <Avatar account={account} />
              <div className="account-identity-main">
                <div className="account-handle-row">
                  <strong
                    className="account-rsi-handle"
                    data-testid="account-display-name"
                  >
                    {displayName({
                      rsiHandle: account.rsiHandle,
                      fallback: "Add your RSI handle",
                    })}
                  </strong>
                  {account.handleVerified && account.rsiHandle ? (
                    <span
                      className="badge badge-verified"
                      data-testid="verified-rsi-handle"
                    >
                      {account.rsiHandle} · verified
                    </span>
                  ) : account.rsiHandle ? (
                    <span className="badge badge-unverified">Pending verification</span>
                  ) : null}
                  {account.handleVerified && account.rsiHandle ? (
                    <button
                      type="button"
                      className="btn-ghost account-unlink-inline"
                      data-testid="unlink-handle"
                      disabled={pending}
                      onClick={() => run(() => unlinkHandleAction())}
                    >
                      Unlink RSI handle
                    </button>
                  ) : null}
                </div>
                <span className="account-sub" data-testid="discord-identity">
                  Discord: {account.globalName ?? account.username} (@{account.username})
                  {state.guildRequired ? " · server member" : ""}
                </span>
              </div>
              <SignOut onRefresh={onRefresh} />
            </div>
          </Panel>

          <Panel
            headingId="rsi-heading"
            title={
              account.handleVerified ? "Organisations" : "RSI handle"
            }
            description={
              account.handleVerified
                ? "Set a default org for the header, or open an org hub. Initialize loads members and ranks into this app."
                : "Verify with a one-time code in your RSI bio."
            }
            narrow
          >
            <HandleSection
              account={account}
              orgSid={account.selectedOrgSid ?? orgSid}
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
