"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { paths, TOOL_NAV } from "@/lib/app-paths";
import { getLandingAuth } from "@/preview/landing-auth";

export default function PreviewHomePage() {
  const [label, setLabel] = useState("Personal view");

  useEffect(() => {
    const auth = getLandingAuth();
    setLabel(auth.orgSid ? `Org view · ${auth.orgSid}` : "Personal view");
  }, []);

  return (
    <div className="app-shell">
      <SiteNav active="home" />
      <PageHeader
        title="Home"
        description="Browser-only preview. Tools work in personal mode; pick an org in the header for org view."
      />
      <p className="access-note" role="status" data-testid="home-view-mode">
        <span className="badge badge-accent">{label}</span>
      </p>
      <Panel headingId="home-tools" title="Tools" description="Open a tool — no org required.">
        <ul className="home-tool-list" data-testid="home-tool-list">
          {TOOL_NAV.filter((link) => link.key !== "home").map((link) => (
            <li key={link.key}>
              <Link href={link.href} className="btn-secondary home-tool-link">
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href={paths.profile} className="btn-ghost home-tool-link">
              Profile
            </Link>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
