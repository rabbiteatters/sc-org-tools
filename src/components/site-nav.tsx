import Link from "next/link";
import { AccountMenu } from "./account-menu";
import { OrgSelector } from "./org-selector";
import { ThemeToggle } from "./theme-toggle";
import { TOOL_NAV, paths, type ToolNavKey } from "@/lib/app-paths";

export function SiteNav({ active }: { active?: ToolNavKey }) {
  return (
    <header className="site-header">
      <Link href={paths.home} className="site-brand">
        SC Org Tools
      </Link>
      <nav className="site-nav" aria-label="Primary">
        {TOOL_NAV.map((link) => (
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
      <OrgSelector />
      <div className="site-header-end">
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  );
}
