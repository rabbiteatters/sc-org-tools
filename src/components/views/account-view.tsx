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
import {
  BetaAccessOwnerPanel,
  BetaAccessUserPanel,
} from "@/components/beta-access-panel";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { RankDisplay } from "@/components/rank-display";
import { SiteNav } from "@/components/site-nav";
import type { AccountState, AccountView as Account } from "@/lib/auth/account-types";
import type { BetaAccessGrant, BetaInviteCode } from "@/lib/auth/beta-access";
import type { RankPermissionRow } from "@/lib/auth/org-permissions";
import { displayName } from "@/lib/auth/display-name";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { orgPath, paths } from "@/lib/app-paths";
import { hrefPath } from "@/lib/channel";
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
        The org’s highest two ranks (and the app owner) can decide what each RSI rank may do in
        this app. At least one rank must keep “manage ranks”.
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

/** Claim / verify RSI handle (used in the RSI profile panel). */
function RsiHandleForm({
  account,
  onRefresh,
}: {
  account: Account;
  onRefresh?: () => void;
}) {
  const { pending, message, run } = useAccountAction(onRefresh);
  const [copied, setCopied] = useState(false);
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

/**
 * Orgs panel for `/profile`: dropdown selection (like ViewOrgControl’s
 * `-None-` → personal), Set as default, Init for the selected unset org,
 * last check, Recheck. Rank editing stays on manage.
 */
function ProfileOrgsSection({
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
  const savedSid = orgSidProp ?? account.selectedOrgSid ?? "";
  const [draftSid, setDraftSid] = useState(savedSid);

  useEffect(() => {
    setDraftSid(savedSid);
  }, [savedSid]);

  const orgs = account.orgs ?? [];
  const dirty = draftSid.toUpperCase() !== savedSid.toUpperCase();
  const draftOrg =
    draftSid === ""
      ? null
      : (orgs.find((org) => org.sid.toUpperCase() === draftSid.toUpperCase()) ?? null);
  const draftNeedsInit = Boolean(draftOrg && !draftOrg.configured);
  const selectDisabled = pending || (orgs.length === 0 && !orgsLoading);

  return (
    <div className="account-block" data-testid="handle-verified">
      <div className="profile-org-select-row" data-testid="account-org-list">
        <label className="account-org-select-label">
          <span className="sr-only">Organisation</span>
          <select
            className="account-org-select"
            data-testid="org-select"
            value={draftSid}
            disabled={selectDisabled}
            aria-label="Organisation"
            onChange={(event) => setDraftSid(event.target.value)}
          >
            <option value="">-None-</option>
            {orgs.map((org) => {
              const selected = savedSid.toUpperCase() === org.sid.toUpperCase();
              return (
                <option
                  key={org.sid}
                  value={org.sid}
                  data-testid={`account-org-${org.sid}`}
                  data-configured={org.configured ? "true" : "false"}
                  data-selected={selected ? "true" : "false"}
                >
                  {org.name ?? org.sid}
                  {org.main ? " (main)" : ""}
                  {org.rank ? ` · ${org.rank}` : ""}
                  {org.configured ? "" : " · not set up"}
                </option>
              );
            })}
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary"
          data-testid="set-default-org"
          disabled={pending || !dirty}
          onClick={() => {
            const data = new FormData();
            data.set("orgSid", draftSid);
            run(() => selectOrgAction(data));
          }}
        >
          Set as default
        </button>
        {draftOrg ? (
          <Link
            href={orgPath(draftOrg.sid, "org")}
            className="btn-secondary"
            data-testid={`account-org-link-${draftOrg.sid}`}
          >
            Open hub
          </Link>
        ) : null}
        {draftNeedsInit && draftOrg ? (
          <button
            type="button"
            className="btn-primary"
            data-testid={`init-org-${draftOrg.sid}`}
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              data.set("orgSid", draftOrg.sid);
              run(() => initOrgAction(data));
            }}
          >
            {pending ? "Working…" : "Initialize"}
          </button>
        ) : null}
      </div>

      {orgs.length === 0 ? (
        <p className="form-hint" data-testid="account-orgs-empty">
          {orgsLoading
            ? "Loading organisations from RSI…"
            : orgsError
              ? orgsError
              : "No public organisations listed on RSI yet."}
        </p>
      ) : null}

      {draftNeedsInit ? (
        <p className="form-hint" data-testid="profile-org-init-hint">
          Any member can initialize an organisation that is not set up yet.
        </p>
      ) : null}

      {draftOrg ? (
        <dl className="account-facts profile-org-meta" data-testid="profile-org-selected">
          <div>
            <dt>Selected</dt>
            <dd>
              <span className="account-org-sid">{draftOrg.sid}</span>
              {draftOrg.rank ? (
                <>
                  {" · "}
                  <RankDisplay rank={draftOrg.rank} className="account-org-rank" />
                </>
              ) : null}
              {draftOrg.configured ? (
                <span className="badge badge-accent">Set up</span>
              ) : (
                <span className="badge">Not set up</span>
              )}
              {savedSid.toUpperCase() === draftOrg.sid.toUpperCase() ? (
                <span className="badge badge-accent">Default</span>
              ) : null}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="form-hint" data-testid="profile-org-none">
          -None- keeps a personal (no org) default.
        </p>
      )}

      <dl className="account-facts profile-org-meta">
        <div>
          <dt>Last checked</dt>
          <dd data-testid="org-last-checked">{formatWhen(account.orgCheckedAt)}</dd>
        </div>
      </dl>

      <div className="form-actions">
        <button
          type="button"
          className="btn-secondary"
          data-testid="recheck-org"
          disabled={pending}
          onClick={() => {
            const data = new FormData();
            if (savedSid) data.set("orgSid", savedSid);
            run(() => recheckOrgAction(data));
          }}
        >
          {pending ? "Working…" : "Recheck"}
        </button>
      </div>

      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
      {account.orgStatus === "hidden" ? (
        <p className="form-hint">
          RSI hides redacted members, so this cannot be confirmed until your main organization is
          public (RSI account, Settings, Privacy).
        </p>
      ) : null}
    </div>
  );
}

/**
 * Org select / init / ranks for the `/org` manage page (not the user profile).
 */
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
  const [orgSid, setOrgSid] = useState(orgSidProp ?? account.selectedOrgSid ?? "");

  useEffect(() => {
    const next = orgSidProp ?? account.selectedOrgSid ?? "";
    setOrgSid(next);
  }, [orgSidProp, account.selectedOrgSid]);

  if (!account.handleVerified || !account.rsiHandle) {
    return (
      <p className="form-hint">
        Verify your RSI handle on{" "}
        <Link href={paths.profile}>your profile</Link> first.
      </p>
    );
  }

  const orgs = account.orgs ?? [];
  const selectedInitialized = Boolean(account.selectedOrgInitialized);

  return (
    <div className="account-block" data-testid="handle-verified">
      <div className="profile-org-select-row">
        <label className="account-org-select-label">
          <span className="sr-only">Organisation</span>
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
                {org.configured ? " · set up" : " · not set up"}
                {org.rank ? ` · ${org.rank}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="account-orgs" data-testid="account-org-list">
        {orgs.length === 0 ? (
          <p className="form-hint" data-testid="account-orgs-empty">
            {orgsLoading
              ? "Loading organisations from RSI…"
              : orgsError
                ? orgsError
                : "No public organisations listed on RSI yet."}
          </p>
        ) : (
          <ul className="account-org-list">
            {orgs.map((org) => {
              const selected = orgSid.toUpperCase() === org.sid.toUpperCase();
              return (
                <li
                  key={org.sid}
                  className={org.configured ? "account-org" : "account-org account-org-muted"}
                  data-configured={org.configured ? "true" : "false"}
                  data-selected={selected ? "true" : "false"}
                  data-testid={`account-org-${org.sid}`}
                >
                  <Link
                    href={orgPath(org.sid, "org")}
                    className="account-org-link"
                    data-testid={`account-org-link-${org.sid}`}
                  >
                    <span className="account-org-name">
                      {org.name ?? org.sid}
                      {selected ? <span className="badge badge-accent">Selected</span> : null}
                      {org.configured ? (
                        <span className="badge badge-accent">Set up</span>
                      ) : (
                        <span className="badge">Not set up</span>
                      )}
                    </span>
                    <span className="account-org-meta">
                      <span className="account-org-sid">{org.sid}</span>
                      {org.rank ? (
                        <RankDisplay rank={org.rank} className="account-org-rank" />
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <dl className="account-facts">
        <div>
          <dt>Status</dt>
          <dd>
            <OrgStatusBadge account={account} orgSid={orgSid || null} />
            {orgSid && selectedInitialized ? (
              <span className="badge badge-accent" data-testid="org-initialized-badge">
                Set up
              </span>
            ) : orgSid ? (
              <span className="badge" data-testid="org-not-initialized-badge">
                Not set up
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Last checked</dt>
          <dd data-testid="org-last-checked">{formatWhen(account.orgCheckedAt)}</dd>
        </div>
      </dl>

      <div className="form-actions">
        {orgSid && !selectedInitialized ? (
          <button
            type="button"
            className="btn-primary"
            data-testid="init-org"
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              data.set("orgSid", orgSid);
              run(() => initOrgAction(data));
            }}
          >
            {pending ? "Working…" : `Initialize ${orgSid}`}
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
          {pending ? "Working…" : "Recheck"}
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

/** User profile: RSI profile + Orgs only. Org hub UI stays on `/{ORG}`. */
export function AccountView({
  state,
  authError,
  onRefresh,
  betaInvites = [],
  betaGrants = [],
}: {
  state: AccountState;
  authError?: string | null;
  onRefresh?: () => void;
  betaInvites?: BetaInviteCode[];
  betaGrants?: BetaAccessGrant[];
}) {
  const { account, demo = false, orgSid, orgsLoading = false, orgsError = null } = state;
  const { pending, run } = useAccountAction(onRefresh);
  const verified = Boolean(account?.handleVerified && account.rsiHandle);

  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader
        title="Profile"
        description="RSI handle, organisations, and beta access."
      />

      {demo ? (
        <p className="access-note" role="note" data-testid="demo-account-note">
          <span className="badge badge-accent">Demo</span>
          Local preview shows your verified RSI handle as the account name.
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
                href={hrefPath(paths.discordLogin(paths.profile))}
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
          <Panel headingId="rsi-heading" title="RSI profile" narrow>
            <div className="account-block" data-testid="account-identity">
              <div className="profile-rsi-row">
                <div className="profile-rsi-main">
                  <div
                    className="profile-rsi-name-row"
                    data-testid="verified-rsi-handle"
                  >
                    <strong
                      className="account-rsi-handle"
                      data-testid="account-display-name"
                    >
                      {displayName({
                        rsiHandle: account.rsiHandle,
                        fallback: account.globalName ?? account.username ?? "Pilot",
                      })}
                    </strong>
                    <span
                      className={
                        verified ? "badge badge-verified" : "badge badge-unverified"
                      }
                      data-testid="account-verify-tag"
                    >
                      {verified ? "verified" : "unverified"}
                    </span>
                  </div>
                  <span className="account-sub" data-testid="discord-identity">
                    Signed in via Discord as {account.globalName ?? account.username}
                  </span>
                </div>
                <div className="profile-rsi-actions">
                  {verified ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid="unlink-handle"
                      disabled={pending}
                      onClick={() => run(() => unlinkHandleAction())}
                    >
                      Unlink
                    </button>
                  ) : null}
                  <SignOut onRefresh={onRefresh} />
                </div>
              </div>
              {!verified ? (
                <RsiHandleForm account={account} onRefresh={onRefresh} />
              ) : null}
            </div>
          </Panel>

          {verified ? (
            <Panel
              headingId="orgs-heading"
              title="Orgs"
              description="Pick a default org for the header (-None- for personal). Open hub visits the selected organisation."
              narrow
            >
              <ProfileOrgsSection
                account={account}
                orgSid={account.selectedOrgSid ?? orgSid}
                orgsLoading={orgsLoading}
                orgsError={orgsError}
                onRefresh={onRefresh}
              />
            </Panel>
          ) : null}

          <BetaAccessUserPanel betaAccess={Boolean(account.betaAccess)} />
          {account.isAppOwner ? (
            <BetaAccessOwnerPanel invites={betaInvites} grants={betaGrants} />
          ) : null}
        </>
      )}
    </div>
  );
}
