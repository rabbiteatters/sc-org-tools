"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { TOOL_NAV } from "@/lib/app-paths";
import { defaultHomeLayout, enabledWidgetIds } from "@/lib/home-widgets";
import { getLandingAuth } from "@/preview/landing-auth";

export default function PreviewHomePage() {
  const [label, setLabel] = useState("Personal view");
  const layout = defaultHomeLayout("personal");
  const widgetIds = enabledWidgetIds(layout);

  useEffect(() => {
    const auth = getLandingAuth();
    setLabel(auth.orgSid ? `Personal home · tools for ${auth.orgSid}` : "Personal view");
  }, []);

  return (
    <div className="app-shell" data-testid="home-page">
      <SiteNav active="home" />
      <PageHeader
        title="Home"
        description="Browser-only preview. Tools work in personal mode; pick an org in the header for org view."
      />
      <p className="access-note" role="status" data-testid="home-view-mode">
        <span className="badge badge-accent">{label}</span>
      </p>
      <p className="form-hint" data-testid="home-layout-source">
        Layout: built-in default (preview)
      </p>
      {widgetIds.includes("tools") ? (
        <Panel headingId="home-tools" title="Tools" description="Open a tool — no org required.">
          <ul className="home-tool-list" data-testid="home-tool-list">
            {TOOL_NAV.filter((link) => link.key !== "home").map((link) => (
              <li key={link.key}>
                <Link href={link.href} className="btn-secondary home-tool-link">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {widgetIds.includes("recent") ? (
        <Panel headingId="home-recent" title="Recent mining" description="Preview has no live lots.">
          <p className="form-hint" data-testid="home-recent-empty">
            No mining lots yet.
          </p>
        </Panel>
      ) : null}
      {widgetIds.includes("account") ? (
        <Panel headingId="home-account" title="Account" description="Preview demo account.">
          <p className="form-hint" data-testid="home-account">
            Sign in on the live app to customize your homepage.
          </p>
        </Panel>
      ) : null}
    </div>
  );
}
