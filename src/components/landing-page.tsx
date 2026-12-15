import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { paths } from "@/lib/app-paths";

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

export function LandingPage() {
  return (
    <main className="landing" data-testid="landing-page">
      <div className="landing-atmosphere" aria-hidden="true" />
      <div className="landing-top">
        <ThemeToggle />
      </div>
      <section className="landing-hero">
        <h1 className="landing-brand">SC Org Tools</h1>
        <p className="landing-lead">
          Track mining runs, storage, crafting, and reputation — sign in with the
          org, or try the browser-only preview.
        </p>
        <div className="landing-actions">
          {PREVIEW ? (
            <Link
              href={paths.preview}
              className="btn-primary landing-cta"
              data-testid="landing-enter-preview"
            >
              Enter preview
            </Link>
          ) : (
            <>
              <a
                href={paths.discordLogin(paths.preview)}
                className="btn-primary landing-cta"
                data-testid="landing-discord-login"
              >
                Sign in with Discord
              </a>
              <Link
                href={paths.preview}
                className="btn-secondary landing-cta"
                data-testid="landing-enter-preview"
              >
                Try preview
              </Link>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
