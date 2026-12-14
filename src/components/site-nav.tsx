import Link from "next/link";
import { AccountMenu } from "./account-menu";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { key: "mining", href: "/", label: "Mining" },
  { key: "storage", href: "/storage", label: "Storage" },
  { key: "craft", href: "/craft", label: "Crafting" },
  { key: "catalog", href: "/catalog", label: "Catalog" },
  { key: "rep", href: "/rep", label: "Reputation" },
] as const;

export function SiteNav({
  active,
}: {
  active?: (typeof LINKS)[number]["key"] | "account";
}) {
  return (
    <header className="site-header">
      <Link href="/" className="site-brand">
        SC Org Tools
      </Link>
      <nav className="site-nav" aria-label="Primary">
        {LINKS.map((link) => (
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
      <AccountMenu />
      <ThemeToggle />
    </header>
  );
}