import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

export function SiteNav({ active }: { active: "mining" | "craft" }) {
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
      <span className="nav-spacer" aria-hidden="true" />
      <ThemeToggle />
    </nav>
  );
}
