"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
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

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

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

function PreviewOnly() {
  return (
    <div className="landing-actions">
      <Link
        href={paths.preview}
        className="btn-primary landing-cta"
        data-testid="landing-enter-preview"
      >
        Enter preview
      </Link>
      <p className="landing-note" data-testid="landing-preview-note">
        Discord login and RSI bio verification run on the full org app — this
        static demo stays in your browser.
      </p>
    </div>
  );
}

function SignedInVerify({
  state,
}: {
  state: AccountState;
}) {
  const account = state.account!;
  const demo = Boolean(state.demo);
  const { pending, message, run } = useLandingAction(demo);
  const [copied, setCopied] = useState(false);
  const [orgSid, setOrgSid] = useState(state.orgSid ?? "");
  const code = account.verificationCode;

  if (account.handleVerified && account.rsiHandle) {
    return (
      <div className="landing-auth" data-testid="landing-verified">
        <p className="landing-auth-status">
          Signed in as <strong>{account.globalName ?? account.username}</strong>
          {" · "}
          <strong>{account.rsiHandle}</strong> verified
          {account.orgMember && orgSid ? ` · ${orgSid}` : ""}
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
        {message ? (
          <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
            {message.text}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="landing-auth" data-testid="landing-verify">
      <p className="landing-auth-status">
        Signed in as <strong>{account.globalName ?? account.username}</strong>
        {" · "}
        paste a one-time code into your RSI bio to prove the handle.
      </p>
      <form
        className="landing-form"
        action={(formData) => run(() => startHandleClaimAction(formData))}
      >
        <label className="field">
          <span>Organisation SID</span>
          <input
            name="orgSid"
            value={orgSid}
            onChange={(event) => setOrgSid(event.target.value.toUpperCase())}
            placeholder="e.g. CORP"
            autoComplete="organization"
            maxLength={20}
            pattern="[A-Za-z0-9_-]{2,20}"
            data-testid="landing-org-input"
            disabled={demo}
          />
        </label>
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
          <Link href={paths.preview} className="btn-secondary landing-cta" data-testid="landing-enter-preview">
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
          <form
            className="landing-actions"
            action={(formData) => {
              formData.set("orgSid", orgSid);
              run(() => verifyHandleAction(formData));
            }}
          >
            <input type="hidden" name="orgSid" value={orgSid} />
            <button
              type="submit"
              className="btn-primary landing-cta"
              disabled={pending}
              data-testid="landing-verify-handle"
            >
              {pending ? "Checking RSI…" : `Verify ${account.rsiHandle ?? "handle"}`}
            </button>
          </form>
        </div>
      ) : null}
      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}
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
        <Link
          href={paths.preview}
          className="btn-secondary landing-cta"
          data-testid="landing-enter-preview"
        >
          Try preview
        </Link>
      </div>
      {state.enabled ? (
        <p className="landing-note">
          After Discord, enter your organisation SID and RSI handle to get a
          one-time bio verification code.
        </p>
      ) : null}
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
          Sign in with Discord, verify your RSI handle with a one-time bio code,
          or try the browser-only preview.
        </p>
        {PREVIEW || state.demo ? (
          <PreviewOnly />
        ) : state.account ? (
          <SignedInVerify state={state} />
        ) : (
          <SignInGate state={state} />
        )}
      </section>
    </main>
  );
}
