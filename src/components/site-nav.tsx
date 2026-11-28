import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

export function SiteNav({
  active,
}: {
  active: "mining" | "craft" | "rep" | "catalog";
}) {
  return (
    <nav className="site-nav" aria-label="Primary">
      <Link
        href="/"
        className={active === "mining" ? "nav-link active" : "nav-link"}
      >
        Mining tracker
      </Link>
      <Link
        href="/craft"
        className={active === "craft" ? "nav-link active" : "nav-link"}
      >
        Blueprints & Wikelo
      </Link>
      <Link
        href="/catalog"
        className={active === "catalog" ? "nav-link active" : "nav-link"}
      >
        Catalog
      </Link>
      <Link
        href="/rep"
        className={active === "rep" ? "nav-link active" : "nav-link"}
      >
        Faction rep
      </Link>
      <span className="nav-spacer" aria-hidden="true" />
      <ThemeToggle />
    </nav>
  );
}
