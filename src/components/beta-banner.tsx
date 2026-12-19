import { AppChromeOffset } from "@/components/app-chrome-offset";
import { buildSha } from "@/lib/build-info";
import { isBetaChannel } from "@/lib/channel";

/** Prefills a new GitHub issue for beta feedback. */
const BETA_REPORT_ISSUE_URL =
  "https://github.com/rabbiteatters/sc-org-tools/issues/new?title=" +
  encodeURIComponent("Beta: ") +
  "&body=" +
  encodeURIComponent(
    [
      "## What happened",
      "",
      "## Steps to reproduce",
      "",
      "## Expected",
      "",
      "## Notes",
      "- Seen on https://sc-org-tools.rabbiteatter.app/beta",
      "",
    ].join("\n"),
  );

/**
 * Full-width strip so testers always know they are on the auto-published
 * beta slot, not stable prod. Stable/Beta switch lives under Settings.
 */
export function BetaBanner() {
  if (!isBetaChannel()) return null;
  const sha = buildSha();

  return (
    <div className="beta-banner" role="status" data-testid="beta-banner">
      <AppChromeOffset />
      <p>
        <strong>Beta</strong> — test build{" "}
        <code className="beta-banner-build" data-testid="beta-banner-build">
          {sha}
        </code>
        . Prod stays at the site root. Expect breakage; please report issues.
      </p>
      <a
        className="btn-ghost"
        href={BETA_REPORT_ISSUE_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="beta-report-issue"
      >
        Report issue
      </a>
    </div>
  );
}
