import type { ReactNode } from "react";
import { BuildIdBadge } from "./build-id-badge";
import { GameVersionChrome } from "./game-version-chrome";

const REFERRAL_URL =
  "https://www.robertsspaceindustries.com/enlist?referral=STAR-FHQJ-CZWQ";
const RSI_HANDLE = "rabbiteatter";

type SiteFooterProps = {
  /** Optional page-specific attribution or data notes above the creator line. */
  children?: ReactNode;
};

/** Shared page footer: optional notes plus creator RSI handle and referral. */
export function SiteFooter({ children }: SiteFooterProps) {
  return (
    <footer className="site-footer" data-testid="site-footer">
      {children ? <p className="site-footer-note">{children}</p> : null}
      <div className="site-footer-meta">
        <div className="site-footer-badges">
          <GameVersionChrome placement="footer" />
          <BuildIdBadge />
        </div>
        <p className="site-footer-creator">
          Creator notes — RSI handle:{" "}
          <a
            href={`https://robertsspaceindustries.com/citizens/${RSI_HANDLE}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            {RSI_HANDLE}
          </a>
          {" · "}
          Refer code:{" "}
          <a href={REFERRAL_URL} rel="noopener noreferrer" target="_blank">
            STAR-FHQJ-CZWQ
          </a>
        </p>
      </div>
    </footer>
  );
}
