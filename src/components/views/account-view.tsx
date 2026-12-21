"use client";

import { useEffect, useState, useTransition } from "react";
import {
  initOrgAction,
  recheckOrgAction,
  saveRankPermissionsAction,
  selectOrgAction,
  startHandleClaimAction,
  unlinkHandleAction,
  verifyHandleAction,
  type ActionResult,
} from "@/app/account-actions";
import Link from "next/link";
import { DefaultOrgSettings } from "@/components/default-org-settings";
import { useNoticeToast } from "@/components/notice-toast";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { RankDisplay } from "@/components/rank-display";
import { SiteNav } from "@/components/site-nav";
import type { AccountOrg, AccountState, AccountView as Account } from "@/lib/auth/account-types";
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
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();
  function run(task: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await task();
      showNotice(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      notifyAuthChanged();
      if (onRefresh) onRefresh();
      else router.refresh();
    });
  }
  return { pending, run };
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
  const { pending, run } = useAccountAction(onRefresh);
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
    </div>
  );
}

function ProfilePicture({ account, name }: { account: Account; name: string }) {
  const src =
    account.handleVerified && account.rsiHandle
      ? (account.rsiAvatarUrl ?? null)
      : account.avatarUrl;
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- RSI/Discord avatar hosts are not in next/image config
      <img
        className="account-avatar profile-rsi-avatar"
        src={src}
        alt=""
        width={64}
        height={64}
        data-testid="profile-picture"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      className="account-avatar account-avatar-fallback profile-rsi-avatar"
      data-testid="profile-picture"
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function OrgLogo({ org }: { org: Pick<AccountOrg, "sid" | "logoUrl"> }) {
  if (org.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- RSI CDN logo; no next/image remote config
      <img
        className="profile-org-dd-logo"
        src={org.logoUrl}
        alt=""
        width={36}
        height={36}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span className="profile-org-dd-logo profile-org-dd-logo-fallback" aria-hidden="true">
      {org.sid.slice(0, 2).toUpperCase()}
    </span>
  );
}

/** RSI organisations for the signed-in player. Default org is on Profile Settings; hub actions are on app Settings. */
function ProfileOrgMembership({
  account,
  orgsLoading = false,
  orgsError = null,
  onRefresh,
}: {
  account: Account;
  orgsLoading?: boolean;
  orgsError?: string | null;
  onRefresh?: () => void;
}) {
  const { pending, run } = useAccountAction(onRefresh);
  const orgs = account.orgs ?? [];
  const allRanks = orgs.map((org) => org.rank).filter((rank): rank is string => Boolean(rank));
  const savedSid = account.selectedOrgSid ?? "";

  return (
    <div className="account-block profile-orgs" data-testid="handle-verified">
      {orgs.length === 0 ? (
        <p className="form-hint" data-testid="account-orgs-empty">
          {orgsLoading
            ? "Loading organisations from RSI…"
            : orgsError
              ? orgsError
              : "No public organisations listed on RSI yet."}
        </p>
      ) : (
        <ul className="profile-org-memberships" data-testid="profile-org-memberships">
          {orgs.map((org) => (
            <li
              key={org.sid}
              className="profile-org-membership"
              data-testid={`profile-org-${org.sid}`}
            >
              <OrgLogo org={org} />
              <span className="profile-org-dd-body">
                <span className="profile-org-dd-name">
                  {org.name ?? org.sid}
                  {org.main ? <span className="badge">Main</span> : null}
                </span>
                <RankDisplay
                  rank={org.rank}
                  allRanks={allRanks}
                  empty="—"
                  className="profile-org-dd-rank"
                />
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="profile-org-checked-row">
        <span className="profile-org-checked-label">Last checked</span>
        <span className="profile-org-checked-when">
          <span className="profile-org-checked-value" data-testid="org-last-checked">
            {formatWhen(account.orgCheckedAt)}
          </span>
          <button
            type="button"
            className="btn-ghost profile-org-recheck-btn"
            data-testid="recheck-org"
            disabled={pending}
            aria-label={pending ? "Rechecking organisations" : "Recheck organisations"}
            title={pending ? "Working…" : "Recheck"}
            onClick={() => {
              const data = new FormData();
              if (savedSid) data.set("orgSid", savedSid);
              run(() => recheckOrgAction(data));
            }}
          >
            <svg
              className={
                pending
                  ? "profile-org-recheck-icon is-pending"
                  : "profile-org-recheck-icon"
              }
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.6-6.3" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>
        </span>
      </div>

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
  const { pending, run } = useAccountAction(onRefresh);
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

    </div>
  );
}

type ProfileMode = "view" | "edit" | "settings";

/** User profile: RSI handle, organisation memberships, and character settings such as default org. */
export function AccountView({
  state,
  authError,
  onRefresh,
}: {
  state: AccountState;
  authError?: string | null;
  onRefresh?: () => void;
}) {
  const { account, demo = false, orgsLoading = false, orgsError = null } = state;
  const { pending, run } = useAccountAction(onRefresh);
  const verified = Boolean(account?.handleVerified && account.rsiHandle);
  const [mode, setMode] = useState<ProfileMode>("view");
  const editing = mode === "edit";

  return (
    <div className="app-shell">
      <SiteNav active="profile" />
      <PageHeader
        title="Profile"
        description="RSI handle, organisation memberships, and character settings."
        actions={
          account ? (
            <div className="profile-mode-bar" data-testid="profile-mode-bar">
              <button
                type="button"
                className={mode === "view" ? "btn-secondary active" : "btn-secondary"}
                data-testid="profile-mode-view"
                aria-pressed={mode === "view"}
                onClick={() => setMode("view")}
              >
                View
              </button>
              <button
                type="button"
                className={mode === "edit" ? "btn-secondary active" : "btn-secondary"}
                data-testid="profile-mode-edit"
                aria-pressed={mode === "edit"}
                onClick={() => setMode("edit")}
              >
                Edit
              </button>
              <button
                type="button"
                className={mode === "settings" ? "btn-secondary active" : "btn-secondary"}
                data-testid="profile-open-settings"
                aria-pressed={mode === "settings"}
                onClick={() => setMode("settings")}
              >
                Settings
              </button>
            </div>
          ) : null
        }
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
      ) : mode === "settings" ? (
        <Panel
          headingId="profile-default-org-heading"
          title="Default organisation"
          description="Used by the header. -None- is personal."
          narrow
        >
          {verified ? (
            <DefaultOrgSettings
              account={account}
              orgsLoading={orgsLoading}
              orgsError={orgsError}
              onRefresh={onRefresh}
            />
          ) : (
            <p className="form-hint" data-testid="profile-settings-unverified">
              Verify your RSI handle in Edit before choosing a default organisation.
            </p>
          )}
        </Panel>
      ) : (
        <>
          <Panel headingId="rsi-heading" title="RSI profile" narrow>
            <div className="account-block" data-testid="account-identity">
              <div className="profile-rsi-row">
                <div className="profile-rsi-main">
                  <ProfilePicture
                    account={account}
                    name={displayName({
                      rsiHandle: account.rsiHandle,
                      fallback: account.globalName ?? account.username ?? "Pilot",
                    })}
                  />
                  <div className="profile-rsi-copy">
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
                </div>
                {verified && editing ? (
                  <div className="profile-rsi-actions">
                    <button
                      type="button"
                      className="btn-danger"
                      data-testid="unlink-handle"
                      disabled={pending}
                      onClick={() => run(() => unlinkHandleAction())}
                    >
                      Unlink
                    </button>
                  </div>
                ) : null}
              </div>
              {!verified && editing ? (
                <RsiHandleForm account={account} onRefresh={onRefresh} />
              ) : null}
              {!verified && !editing ? (
                <p className="form-hint" data-testid="profile-view-unverified">
                  RSI handle is not verified yet. Use Edit to add it.
                </p>
              ) : null}
            </div>
          </Panel>

          {verified ? (
            <Panel
              headingId="orgs-heading"
              title="Orgs"
              description="Organisations listed on your RSI profile."
              narrow
            >
              <ProfileOrgMembership
                account={account}
                orgsLoading={orgsLoading}
                orgsError={orgsError}
                onRefresh={onRefresh}
              />
            </Panel>
          ) : null}
        </>
      )}
    </div>
  );
}
