import Link from "next/link";
import { toolNav } from "@/lib/app-paths";

/** Links into org-scoped tools for a given SID. */
export function OrgToolLinks({
  orgSid,
  orgName,
}: {
  orgSid: string;
  orgName?: string | null;
}) {
  const sid = orgSid.trim().toUpperCase();
  const nav = toolNav(sid).filter((link) => link.key !== "org");

  return (
    <div className="org-tool-links" data-testid="org-tool-links" data-org={sid}>
      <p className="panel-lead">
        Open {orgName ?? sid} tools under <code>/{sid}/…</code>
      </p>
      <ul className="home-tool-list">
        {nav.map((link) => (
          <li key={link.key}>
            <Link
              href={link.href}
              className="btn-secondary home-tool-link"
              data-testid={`org-tool-${link.key}`}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
