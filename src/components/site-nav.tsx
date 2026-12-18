"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "./account-menu";
import { BetaChannelToggle } from "./beta-channel-toggle";
import { OrgSelector } from "./org-selector";
import { ThemeToggle } from "./theme-toggle";
import { ViewModeToggle } from "./view-mode-toggle";
import { orgSidFromPathname, toolNav, toolPaths, type ToolNavKey } from "@/lib/app-paths";

export function SiteNav({ active }: { active?: ToolNavKey }) {
  const pathname = usePathname();
  const orgSid = orgSidFromPathname(pathname);
  const nav = toolNav(orgSid);
  const homeHref = toolPaths(orgSid).home;

  return (
    <header className="site-header">
      <div className="site-header-top">
        <div className="site-header-start">
          <Link href={homeHref} className="site-brand">
            SC Org Tools
          </Link>
          <ViewModeToggle />
        </div>
        <div className="site-header-end">
          <div className="site-header-end-row site-header-end-org"><OrgSelector /></div>
          <div className="site-header-end-row site-header-end-account">
            <BetaChannelToggle />
            <ThemeToggle />
            <AccountMenu />
          </div>

        </div>
      </div>
      <nav className="site-nav" aria-label="Primary">
        {nav.map((link) => (
          <Link
            key={link.key}
            href={link.href}
            className={active === link.key ? "nav-link active" : "nav-link"}
            aria-current={active === link.key ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
