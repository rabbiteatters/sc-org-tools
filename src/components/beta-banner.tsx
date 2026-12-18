import { isBetaChannel, prodHref } from "@/lib/channel";

/**
 * Full-width strip so testers always know they are on the auto-published
 * beta slot, not stable prod.
 */
export function BetaBanner() {
  if (!isBetaChannel()) return null;

  return (
    <div className="beta-banner" role="status" data-testid="beta-banner">
      <p>
        <strong>Beta</strong> — test build. Prod stays at the site root. Expect
        breakage; please report issues.
      </p>
      <a className="btn-ghost" href={prodHref("/")}>
        Open stable
      </a>
    </div>
  );
}
