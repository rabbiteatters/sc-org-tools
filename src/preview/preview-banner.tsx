"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getLandingAuth } from "./landing-auth";
import { resetPreviewState } from "./store";

const REPO_URL = "https://github.com/rabbiteatters/sc-org-tools";
const LIVE_URL = "https://sc-org-tools.rabbiteatter.app";

export function PreviewBanner() {
  const [confirming, setConfirming] = useState(false);
  const [guestOrg, setGuestOrg] = useState<string | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const auth = getLandingAuth();
    setGuestOrg(!auth.signedIn && auth.orgSid ? auth.orgSid : null);
  }, [pathname]);

  if (pathname === "/" || pathname === "") return null;

  return (
    <div className="preview-banner" role="note">
      <p>
        <strong>Preview:</strong> data stays in your browser. This static demo
        has no database or server; the full app shares data across the org.
        {guestOrg ? (
          <>
            {" "}
            Guest org: <strong data-testid="preview-guest-org">{guestOrg}</strong>.
          </>
        ) : null}{" "}
        <a href={LIVE_URL} target="_blank" rel="noreferrer">
          Live app
        </a>
        {" · "}
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </p>
      {confirming ? (
        <span className="preview-banner-actions">
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              resetPreviewState();
              setConfirming(false);
            }}
          >
            Confirm reset
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="btn-ghost"
          onClick={() => setConfirming(true)}
        >
          Reset demo
        </button>
      )}
    </div>
  );
}
