"use client";

import Link from "next/link";
import { useRouter as useNextRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  logoutAction,
  startHandleClaimAction,
  verifyHandleAction,
  type ActionResult,
} from "@/app/account-actions";
import { ThemeToggle } from "@/components/theme-toggle";
import type { AccountState } from "@/lib/auth/account-types";
import { paths } from "@/lib/app-paths";
import { useRouter } from "@/lib/use-router";
import {
  claimLandingHandle,
  getLandingAuth,
  setGuestOrg,
  signInLandingDemo,
  signOutLandingDemo,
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
    if (!auth.handleVerified || !auth.rsiHandle || auth.orgsFetchedAt) return;
    let cancelled = false;
    void loadOrgsForVerifiedHandle(auth).then((next) => {
      if (!cancelled) onOrgs(next);
    });
    return () => {
      cancelled = true;
    };
    // Intentionally key off verify + fetch stamp only.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid re-fetch loops
  }, [auth.handleVerified, auth.rsiHandle, auth.orgsFetchedAt]);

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
      <div className="landing-actions">
        <Link
          href={paths.preview}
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

/** Collect organisation name before opening tools without Discord. */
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
        onClick={() => setAsking(true)}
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
        router.push(paths.preview);
      }}
    >
      <label className="field">
        <span>Organisation</span>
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
    rsiHandle: null,
    verificationCode: null,
    handleVerified: false,
    orgs: [],
    orgsError: null,
    orgsFetchedAt: null,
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
          Discord, Try preview asks for your organisation name only.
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
            href={paths.preview}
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
    return (
      <div className="landing-auth" data-testid="landing-verified">
        <p className="landing-auth-status">
          Signed in as{" "}
          <strong data-testid="landing-display-name">{account.rsiHandle}</strong>
          {" · "}
          <span className="badge badge-accent">Verified</span>
        </p>
        <div className="landing-actions">
          <Link
            href={paths.preview}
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
          <Link
            href={paths.preview}
            className="btn-secondary landing-cta"
            data-testid="landing-enter-preview"
          >
            Try preview
          </Link>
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

function SignInGate({ state }: { state: AccountState }) {
  return (
    <div className="landing-auth" data-testid="landing-sign-in">
      <div className="landing-actions">
        {state.enabled ? (
          <a
            href={paths.discordLogin(paths.landing)}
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
        {PREVIEW ? (
          <GuestOrgOpen />
        ) : (
          <Link
            href={paths.preview}
            className="btn-secondary landing-cta"
            data-testid="landing-enter-preview"
          >
            Try preview
          </Link>
        )}
      </div>
      {state.enabled ? (
        <p className="landing-note">
          After Discord, enter your RSI handle to get a one-time bio verification
          code. Without Discord, Try preview asks for your organisation name.
        </p>
      ) : (
        <p className="landing-note">
          Discord is unavailable here — enter an organisation name to open the
          browser-only tools.
        </p>
      )}
    </div>
  );
}

export function LandingPage({ state }: { state: AccountState }) {
  return (
    <main className="landing" data-testid="landing-page">
      <div className="landing-atmosphere" aria-hidden="true" />
      <div className="landing-top">
        <ThemeToggle />
      </div>
      <section className="landing-hero">
        <h1 className="landing-brand">SC Org Tools</h1>
        <p className="landing-lead">
          Sign in with Discord, then verify your RSI handle — that handle is your
          name in the tools — or open the browser-only preview with an
          organisation name.
        </p>
        {PREVIEW ? (
          <StaticLandingVerify />
        ) : state.account ? (
          <SignedInVerify state={state} />
        ) : (
          <SignInGate state={state} />
        )}
      </section>
    </main>
  );
}
