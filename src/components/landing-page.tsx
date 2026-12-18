"use client";

import Link from "next/link";
import { useRouter as useNextRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  logoutAction,
  selectOrgAction,
  startHandleClaimAction,
  verifyHandleAction,
  type ActionResult,
} from "@/app/account-actions";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import type { AccountState } from "@/lib/auth/account-types";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { paths } from "@/lib/app-paths";
import { hrefPath, isBetaChannel } from "@/lib/channel";
import { useRouter } from "@/lib/use-router";
import {
  claimLandingHandle,
  getLandingAuth,
  setGuestOrg,
  setLandingOrgSid,
  signInLandingDemo,
  signOutLandingDemo,
  unlockPersonalTools,
  verifyLandingHandle,
  type LandingAuthState,
} from "@/preview/landing-auth";
import { loadOrgsForVerifiedHandle } from "@/preview/load-orgs";

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

/** Verified landing chip: keep trying to load RSI orgs for the handle. */
function VerifiedLanding({
  auth,
  pending,
  message,
  onSignOut,
  onOrgs,
}: {
  auth: LandingAuthState;
  pending: boolean;
  message: { kind: "ok" | "error"; text: string } | null;
  onSignOut: () => void;
  onOrgs: (state: LandingAuthState) => void;
}) {
  useEffect(() => {
    if (!auth.handleVerified || !auth.rsiHandle) return;
    let cancelled = false;
    void loadOrgsForVerifiedHandle(auth).then((next) => {
      if (!cancelled) onOrgs(next);
    });
    return () => {
      cancelled = true;
    };
    // loadOrgsForVerifiedHandle no-ops when the per-handle cache is fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verify identity only
  }, [auth.handleVerified, auth.rsiHandle]);

  const [orgSid, setOrgSid] = useState(auth.orgSid ?? "");

  useEffect(() => {
    setOrgSid(auth.orgSid ?? "");
  }, [auth.orgSid]);

  return (
    <div className="landing-auth" data-testid="landing-verified">
      <p className="landing-auth-status">
        Signed in as <strong data-testid="landing-display-name">{auth.rsiHandle}</strong>
        {" · "}
        <span className="badge badge-accent">Verified</span>
        {auth.orgs.length > 0 ? (
          <>
            {" · "}
            <span data-testid="landing-org-count">
              {auth.orgs.length} org{auth.orgs.length === 1 ? "" : "s"} from RSI
            </span>
          </>
        ) : auth.orgsError ? (
          <>
            {" · "}
            <span className="landing-note" data-testid="landing-orgs-error">
              {auth.orgsError}
            </span>
          </>
        ) : !auth.orgsFetchedAt ? (
          <>
            {" · "}
            <span className="landing-note" data-testid="landing-orgs-loading">
              Loading orgs from RSI…
            </span>
          </>
        ) : null}
      </p>
      {auth.orgs.length > 0 ? (
        <label className="field landing-org-field">
          <span>Active organisation</span>
          <select
            className="account-org-select"
            data-testid="landing-org-select"
            value={orgSid}
            onChange={(event) => {
              const next = event.target.value;
              setOrgSid(next);
              onOrgs(setLandingOrgSid(next || null));
            }}
          >
            <option value="">Personal (no org)</option>
            {auth.orgs.map((org) => (
              <option key={org.sid} value={org.sid}>
                {org.name ?? org.sid}
                {org.main ? " (main)" : ""}
                {org.rank ? ` · ${org.rank}` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="landing-actions">
        <Link
          href={paths.home}
          className="btn-primary landing-cta"
          data-testid="landing-enter-tools"
        >
          Open tools
        </Link>
        <button
          type="button"
          className="btn-ghost landing-cta"
          data-testid="landing-sign-out"
          disabled={pending}
          onClick={onSignOut}
        >
          Sign out
        </button>
      </div>
      <Message message={message} />
    </div>
  );
}

/** Open browser-only tools: personal by default, optional guest org. */
function GuestOrgOpen() {
  const router = useNextRouter();
  const [asking, setAsking] = useState(false);
  const [orgSid, setOrgSid] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!asking) {
    return (
      <button
        type="button"
        className="btn-secondary landing-cta"
        data-testid="landing-enter-preview"
        onClick={() => {
          const result = unlockPersonalTools();
          if (result.ok) router.push(paths.home);
          else setAsking(true);
        }}
      >
        Try preview
      </button>
    );
  }

  return (
    <form
      className="landing-form"
      data-testid="landing-guest-org"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = setGuestOrg(orgSid);
        if (!result.ok) {
          setError(result.error);
          setPending(false);
          return;
        }
        router.push(paths.home);
      }}
    >
      <label className="field">
        <span>Organisation (optional)</span>
        <input
          name="orgSid"
          value={orgSid}
          onChange={(event) => setOrgSid(event.target.value.toUpperCase())}
          placeholder="e.g. CORP"
          autoComplete="organization"
          maxLength={20}
          pattern="[A-Za-z0-9_-]{2,20}"
          required
          data-testid="landing-org-input"
        />
      </label>
      <div className="landing-actions">
        <button
          type="submit"
          className="btn-primary landing-cta"
          disabled={pending}
          data-testid="landing-guest-open"
        >
          {pending ? "Opening…" : "Open tools"}
        </button>
        <button
          type="button"
          className="btn-ghost landing-cta"
          disabled={pending}
          onClick={() => {
            setAsking(false);
            setError(null);
          }}
        >
          Cancel
        </button>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="landing-note">
          Needed only without Discord. Sign in above to skip this.
        </p>
      )}
    </form>
  );
}

function useLandingAction(demo: boolean) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );
  function run(task: () => Promise<ActionResult>) {
    if (demo) return;
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      notifyAuthChanged();
      router.refresh();
    });
  }
  return { pending: pending || demo, message, setMessage, run };
}

function Message({
  message,
}: {
  message: { kind: "ok" | "error"; text: string } | null;
}) {
  if (!message) return null;
  return (
    <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
      {message.text}
    </p>
  );
}

/** Static preview: local Discord demo + org/handle bio-code flow in localStorage. */
function StaticLandingVerify() {
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<LandingAuthState>(() => ({
    signedIn: false,
    username: "Demo Pilot",
    orgSid: null,
    toolsUnlocked: false,
    rsiHandle: null,
    verificationCode: null,
    handleVerified: false,
    orgs: [],
    orgsHandle: null,
    orgsError: null,
    orgsFetchedAt: null,
    appOrgs: {},
  }));
  const [handle, setHandle] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );

  useEffect(() => {
    const next = getLandingAuth();
    setAuth(next);
    setHandle(next.rsiHandle ?? "");
    setReady(true);
  }, []);

  function apply(
    result:
      | { ok: true; notice: string; state: LandingAuthState }
      | { ok: false; error: string; state: LandingAuthState },
  ) {
    setAuth(result.state);
    setHandle(result.state.rsiHandle ?? handle);
    setMessage(
      result.ok
        ? { kind: "ok", text: result.notice }
        : { kind: "error", text: result.error },
    );
  }

  if (!ready) {
    return (
      <div className="landing-actions" data-testid="landing-static-loading">
        <p className="landing-note">Loading…</p>
      </div>
    );
  }

  if (!auth.signedIn) {
    return (
      <div className="landing-auth" data-testid="landing-sign-in">
        <div className="landing-actions">
          <button
            type="button"
            className="btn-primary landing-cta"
            data-testid="landing-discord-login"
            disabled={pending}
            onClick={() => {
              setPending(true);
              apply(signInLandingDemo());
              setPending(false);
            }}
          >
            Sign in with Discord
          </button>
          <GuestOrgOpen />
        </div>
        <p className="landing-note" data-testid="landing-preview-note">
          Local static demo: Discord is simulated in this browser. Then enter
          your RSI handle for a one-time bio code you can verify locally. Without
          Discord, Try preview opens tools in personal mode (no org required).
        </p>
        <Message message={message} />
      </div>
    );
  }

  if (auth.handleVerified && auth.rsiHandle) {
    return (
      <VerifiedLanding
        auth={auth}
        pending={pending}
        message={message}
        onSignOut={() => {
          setPending(true);
          apply(signOutLandingDemo());
          setPending(false);
        }}
        onOrgs={(next) => setAuth(next)}
      />
    );
  }

  return (
    <div className="landing-auth" data-testid="landing-verify">
      <p className="landing-auth-status">
        Discord linked
        {auth.rsiHandle ? (
          <>
            {" · "}
            verify <strong data-testid="landing-display-name">{auth.rsiHandle}</strong>
          </>
        ) : (
          <> · enter your RSI handle</>
        )}
        {" — "}
        get a one-time code, then verify locally (full app checks your RSI bio).
      </p>
      <form
        className="landing-form"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          apply(claimLandingHandle(handle));
          setPending(false);
        }}
      >
        <label className="field">
          <span>RSI handle</span>
          <input
            name="handle"
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,29}"
            placeholder="Your in-game handle"
            autoComplete="off"
            data-testid="landing-handle-input"
          />
        </label>
        <div className="landing-actions">
          <button
            type="submit"
            className="btn-primary landing-cta"
            disabled={pending}
            data-testid="landing-get-code"
          >
            {pending
              ? "Working…"
              : auth.verificationCode
                ? "Issue a new code"
                : "Get verification code"}
          </button>
          <Link
            href={paths.home}
            className="btn-secondary landing-cta"
            data-testid="landing-enter-preview"
          >
            Open tools
          </Link>
        </div>
      </form>
      {auth.verificationCode ? (
        <div className="landing-code" data-testid="landing-code-box">
          <p>
            In the full app, paste this into your RSI bio. Here, verify locally
            to continue.
          </p>
          <div className="account-code-row">
            <code data-testid="landing-verification-code">{auth.verificationCode}</code>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(auth.verificationCode!)
                  .then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="landing-actions">
            <button
              type="button"
              className="btn-primary landing-cta"
              disabled={pending}
              data-testid="landing-verify-handle"
              onClick={() => {
                setPending(true);
                const result = verifyLandingHandle();
                apply(result);
                if (result.ok && result.state.handleVerified && result.state.rsiHandle) {
                  void loadOrgsForVerifiedHandle(result.state).then((next) => {
                    setAuth(next);
                  });
                }
                setPending(false);
              }}
            >
              {pending ? "Checking…" : `Verify ${auth.rsiHandle}`}
            </button>
          </div>
        </div>
      ) : null}
      <Message message={message} />
      <button
        type="button"
        className="btn-ghost landing-signout-inline"
        data-testid="landing-sign-out"
        disabled={pending}
        onClick={() => {
          setPending(true);
          apply(signOutLandingDemo());
          setPending(false);
        }}
      >
        Sign out
      </button>
    </div>
  );
}

function SignedInVerify({ state }: { state: AccountState }) {
  const account = state.account!;
  const demo = Boolean(state.demo);
  const { pending, message, run } = useLandingAction(demo);
  const [copied, setCopied] = useState(false);
  const code = account.verificationCode;

  if (account.handleVerified && account.rsiHandle) {
    const orgs = account.orgs ?? [];
    return (
      <div className="landing-auth" data-testid="landing-verified">
        <p className="landing-auth-status">
          Signed in as{" "}
          <strong data-testid="landing-display-name">{account.rsiHandle}</strong>
          {" · "}
          <span className="badge badge-accent">Verified</span>
          {orgs.length > 0 ? (
            <>
              {" · "}
              <span data-testid="landing-org-count">
                {orgs.length} org{orgs.length === 1 ? "" : "s"} from RSI
              </span>
            </>
          ) : null}
        </p>
        {orgs.length > 0 ? (
          <label className="field landing-org-field">
            <span>Active organisation</span>
            <select
              className="account-org-select"
              data-testid="landing-org-select"
              defaultValue={account.selectedOrgSid ?? state.orgSid ?? ""}
              disabled={pending}
              onChange={(event) => {
                const data = new FormData();
                data.set("orgSid", event.target.value);
                run(() => selectOrgAction(data));
              }}
            >
              <option value="">Personal (no org)</option>
              {orgs.map((org) => (
                <option key={org.sid} value={org.sid}>
                  {org.name ?? org.sid}
                  {org.main ? " (main)" : ""}
                  {org.rank ? ` · ${org.rank}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="landing-actions">
          <Link
            href={paths.home}
            className="btn-primary landing-cta"
            data-testid="landing-enter-tools"
          >
            Open tools
          </Link>
          <button
            type="button"
            className="btn-ghost landing-cta"
            data-testid="landing-sign-out"
            disabled={pending}
            onClick={() => run(() => logoutAction())}
          >
            Sign out
          </button>
        </div>
        <Message message={message} />
      </div>
    );
  }

  return (
    <div className="landing-auth" data-testid="landing-verify">
      <p className="landing-auth-status">
        Discord linked
        {account.rsiHandle ? (
          <>
            {" · "}
            verify{" "}
            <strong data-testid="landing-display-name">{account.rsiHandle}</strong>
          </>
        ) : (
          <> · enter your RSI handle</>
        )}
        {" — "}
        paste a one-time code into your RSI bio to prove the handle.
      </p>
      <form
        className="landing-form"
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
            data-testid="landing-handle-input"
            disabled={demo}
          />
        </label>
        <div className="landing-actions">
          <button
            type="submit"
            className="btn-primary landing-cta"
            disabled={pending}
            data-testid="landing-get-code"
          >
            {pending ? "Working…" : code ? "Issue a new code" : "Get verification code"}
          </button>
          {!isBetaChannel() ? (
            <Link
              href={paths.home}
              className="btn-secondary landing-cta"
              data-testid="landing-enter-preview"
            >
              Try preview
            </Link>
          ) : null}
        </div>
      </form>
      {code ? (
        <div className="landing-code" data-testid="landing-code-box">
          <p>
            Paste this one-time code into your{" "}
            <a
              href="https://robertsspaceindustries.com/account/profile"
              target="_blank"
              rel="noreferrer"
            >
              RSI profile bio
            </a>
            , save, then verify. You can remove it afterwards.
          </p>
          <div className="account-code-row">
            <code data-testid="landing-verification-code">{code}</code>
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
          <div className="landing-actions">
            <button
              type="button"
              className="btn-primary landing-cta"
              disabled={pending}
              data-testid="landing-verify-handle"
              onClick={() => run(() => verifyHandleAction())}
            >
              {pending ? "Checking RSI…" : `Verify ${account.rsiHandle ?? "handle"}`}
            </button>
          </div>
        </div>
      ) : null}
      <Message message={message} />
      <button
        type="button"
        className="btn-ghost landing-signout-inline"
        data-testid="landing-sign-out"
        disabled={pending}
        onClick={() => run(() => logoutAction())}
      >
        Sign out
      </button>
    </div>
  );
}

function formatSince(iso: string | null | undefined): string {
  if (!iso) return "your first visit";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "a while ago";
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** Scaffold: temporary user+password accounts are not wired to the Discord session yet. */
function TempAccountScaffold() {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="landing-form landing-temp-form"
      data-testid="landing-temp-login"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(
          "Temporary accounts are not connected yet — use Discord for a permanent login, or Try preview.",
        );
      }}
    >
      <p className="landing-auth-status">
        <strong>Temporary account</strong> — local user id + password for a short session.
        Not linked to Discord; data may not carry across devices.
      </p>
      <label className="field">
        <span>User id</span>
        <input
          name="tempUserId"
          autoComplete="username"
          placeholder="e.g. pilot42"
          data-testid="landing-temp-user"
        />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          name="tempPassword"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          data-testid="landing-temp-password"
        />
      </label>
      <div className="landing-actions">
        <button type="submit" className="btn-secondary landing-cta" data-testid="landing-temp-submit">
          Continue with temporary account
        </button>
      </div>
      {message ? (
        <p className="landing-note" role="status" data-testid="landing-temp-note">
          {message}
        </p>
      ) : (
        <p className="landing-note">
          Password login needs a dedicated store and session subject (not Discord id). UI is ready;
          backend wiring is still outstanding.
        </p>
      )}
    </form>
  );
}

function SignInGate({ state }: { state: AccountState }) {
  const onBeta = isBetaChannel();

  // Beta is invite-only: Discord sign-in only — no temp accounts or guest preview.
  if (onBeta) {
    return (
      <div className="landing-auth" data-testid="landing-sign-in">
        <div className="landing-signin-panel" data-testid="landing-discord-panel">
          <p className="landing-auth-status">
            <strong>Beta — invite only</strong> — Sign in with Discord, then redeem an invite
            link or code. Preview and temporary accounts are disabled on this build.
          </p>
          <div className="landing-actions">
            {state.enabled ? (
              <a
                href={hrefPath(paths.discordLogin(paths.landing))}
                className="btn-primary landing-cta"
                data-testid="landing-discord-login"
              >
                Sign in with Discord
              </a>
            ) : (
              <p className="landing-note" data-testid="landing-auth-disabled">
                Discord login is not configured on this server.
              </p>
            )}
          </div>
          <p className="landing-note" data-testid="landing-beta-invite-hint">
            Have an invite link? Open it after signing in, or use the code on the access gate.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-auth" data-testid="landing-sign-in">
      <div className="landing-signin-grid">
        <div className="landing-signin-panel" data-testid="landing-discord-panel">
          <p className="landing-auth-status">
            <strong>Permanent account</strong> — Discord identifies you; then verify your RSI
            handle. Recommended for org tools and shared storage.
          </p>
          <div className="landing-actions">
            {state.enabled ? (
              <a
                href={hrefPath(paths.discordLogin(paths.landing))}
                className="btn-primary landing-cta"
                data-testid="landing-discord-login"
              >
                Sign in with Discord
              </a>
            ) : (
              <p className="landing-note" data-testid="landing-auth-disabled">
                Discord login is not configured on this server.
              </p>
            )}
          </div>
        </div>
        <div className="landing-signin-panel landing-signin-panel-muted">
          <TempAccountScaffold />
        </div>
      </div>
      <div className="landing-actions">
        {PREVIEW ? (
          <GuestOrgOpen />
        ) : (
          <Link
            href={paths.home}
            className="btn-ghost landing-cta"
            data-testid="landing-enter-preview"
          >
            Try preview without signing in
          </Link>
        )}
      </div>
    </div>
  );
}

function WelcomeBack({
  name,
  previousLoginAt,
  onDone,
}: {
  name: string;
  previousLoginAt: string | null | undefined;
  onDone: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2200);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="landing-welcome" data-testid="landing-welcome">
      <p className="landing-welcome-title">Welcome back, {name}</p>
      <p className="landing-welcome-meta">
        {previousLoginAt
          ? `Last login ${formatSince(previousLoginAt)}`
          : "Good to have you here"}
      </p>
    </div>
  );
}

function LandingHome({ state }: { state: AccountState }) {
  const account = state.account!;
  const { pending, message, run } = useLandingAction(Boolean(state.demo));
  const orgs = account.orgs ?? [];
  const name =
    account.rsiHandle ?? account.globalName ?? account.username ?? "pilot";

  return (
    <div className="landing-home" data-testid="landing-home">
      <dl className="landing-home-facts" data-testid="landing-user-info">
        <div>
          <dt>Display name</dt>
          <dd data-testid="landing-display-name">{name}</dd>
        </div>
        <div>
          <dt>RSI handle</dt>
          <dd>{account.rsiHandle ?? "Not verified yet"}</dd>
        </div>
        <div>
          <dt>Account</dt>
          <dd>{account.accountKind === "temporary" ? "Temporary" : "Discord"}</dd>
        </div>
        <div>
          <dt>Last login</dt>
          <dd>{formatSince(account.previousLoginAt ?? account.lastLoginAt)}</dd>
        </div>
      </dl>
      {account.handleVerified && orgs.length > 0 ? (
        <label className="field landing-org-field">
          <span>Active organisation</span>
          <select
            className="account-org-select"
            data-testid="landing-org-select"
            defaultValue={account.selectedOrgSid ?? state.orgSid ?? ""}
            disabled={pending}
            onChange={(event) => {
              const data = new FormData();
              data.set("orgSid", event.target.value);
              run(() => selectOrgAction(data));
            }}
          >
            <option value="">Personal (no org)</option>
            {orgs.map((org) => (
              <option key={org.sid} value={org.sid}>
                {org.name ?? org.sid}
                {org.main ? " (main)" : ""}
                {org.rank ? ` · ${org.rank}` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="landing-actions">
        <Link
          href={paths.home}
          className="btn-primary landing-cta"
          data-testid="landing-enter-tools"
        >
          Open tools
        </Link>
        <Link href={paths.profile} className="btn-secondary landing-cta">
          Account
        </Link>
        <button
          type="button"
          className="btn-ghost landing-cta"
          data-testid="landing-sign-out"
          disabled={pending}
          onClick={() => run(() => logoutAction())}
        >
          Sign out
        </button>
      </div>
      <Message message={message} />
    </div>
  );
}

function SignedInLanding({ state }: { state: AccountState }) {
  const account = state.account!;
  const name =
    account.rsiHandle ?? account.globalName ?? account.username ?? "pilot";
  const [phase, setPhase] = useState<"welcome" | "home">(() => {
    if (typeof window === "undefined") return "welcome";
    try {
      return sessionStorage.getItem("sc-landing-welcome") === account.discordId
        ? "home"
        : "welcome";
    } catch {
      return "welcome";
    }
  });

  if (phase === "welcome") {
    return (
      <WelcomeBack
        name={name}
        previousLoginAt={account.previousLoginAt}
        onDone={() => {
          try {
            sessionStorage.setItem("sc-landing-welcome", account.discordId);
          } catch {
            // ignore
          }
          setPhase("home");
        }}
      />
    );
  }

  if (!account.handleVerified) {
    return <SignedInVerify state={state} />;
  }
  return <LandingHome state={state} />;
}

export function LandingPage({ state }: { state: AccountState }) {
  return (
    <main className="landing" data-testid="landing-page">
      <div className="landing-atmosphere" aria-hidden="true" />
      <div className="landing-top">
        <ThemeToggle />
      </div>
      <section className="landing-hero">
        <div className="landing-brand-lockup">
          <BrandMark size="hero" />
          <h1 className="landing-brand">SC Org Tools</h1>
        </div>
        <p className="landing-lead">
          {isBetaChannel()
            ? "Beta is invite-only. Sign in with Discord, redeem your invite, then verify your RSI handle and open the tools."
            : "Sign in for a permanent Discord account or a temporary user id, verify your RSI handle, then pick an organisation and open the tools."}
        </p>
        {PREVIEW ? (
          <StaticLandingVerify />
        ) : state.account ? (
          <SignedInLanding state={state} />
        ) : (
          <SignInGate state={state} />
        )}
      </section>
    </main>
  );
}
