"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { paths } from "@/lib/app-paths";
import {
  canOpenOrgTools,
  getLandingAuth,
  setGuestOrg,
  unlockPersonalTools,
  type LandingAuthState,
} from "@/preview/landing-auth";

function isPublicPath(pathname: string | null): boolean {
  if (!pathname || pathname === "/") return true;
  return (
    pathname === paths.landing ||
    pathname === paths.profile ||
    pathname === paths.account
  );
}

function GuestOrgForm({
  onSaved,
}: {
  onSaved: (state: LandingAuthState) => void;
}) {
  const router = useRouter();
  const [orgSid, setOrgSid] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <main className="landing" data-testid="preview-org-gate">
      <div className="landing-atmosphere" aria-hidden="true" />
      <section className="landing-hero">
        <div className="landing-brand-lockup">
          <BrandMark size="hero" />
          <h1 className="landing-brand">SC Org Tools</h1>
        </div>
        <p className="landing-lead">
          Open tools in personal mode, or enter an organisation name for org view.
        </p>
        <div className="landing-auth">
          <div className="landing-actions">
            <button
              type="button"
              className="btn-primary landing-cta"
              data-testid="landing-guest-personal"
              disabled={pending}
              onClick={() => {
                setPending(true);
                const result = unlockPersonalTools();
                onSaved(result.state);
                setPending(false);
                router.replace(paths.home);
              }}
            >
              Continue personal
            </button>
          </div>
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
              onSaved(result.state);
              setPending(false);
              router.replace(paths.home);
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
                className="btn-secondary landing-cta"
                disabled={pending}
                data-testid="landing-guest-open"
              >
                {pending ? "Opening…" : "Open with org"}
              </button>
              <a href={paths.landing} className="btn-ghost landing-cta">
                Back to landing
              </a>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : (
              <p className="landing-note">
                Sign in with Discord on the landing page to skip this step.
              </p>
            )}
          </form>
        </div>
      </section>
    </main>
  );
}

/** Blocks tool routes until Discord is signed in, personal unlock, or a guest org. */
export function PreviewAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<LandingAuthState | null>(null);

  useEffect(() => {
    setAuth(getLandingAuth());
    setReady(true);
  }, [pathname]);

  if (isPublicPath(pathname)) return children;
  if (!ready || !auth) {
    return (
      <div className="app-shell" data-testid="preview-access-loading">
        <p className="empty-state">Loading…</p>
      </div>
    );
  }
  if (canOpenOrgTools(auth)) return children;
  return <GuestOrgForm onSaved={setAuth} />;
}
