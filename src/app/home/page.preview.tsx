"use client";

import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { SiteNav } from "@/components/site-nav";
import { TOOL_NAV } from "@/lib/app-paths";
import { defaultHomeLayout, enabledWidgetIds } from "@/lib/home-widgets";

export default function PreviewHomePage() {
  // Preview /home is always personal scope (no org URL prefix).
  const layout = defaultHomeLayout("personal");
  const widgetIds = enabledWidgetIds(layout);

  return (
    <div className="app-shell" data-testid="home-page" data-home-scope="personal">
      <SiteNav active="home" />
      <PageHeader
        title={
          <>
            <span
              className="home-title-chip home-title-chip-scope-personal"
              data-testid="home-scope-chip"
              data-scope="personal"
            >
              Personal
            </span>
            <span data-testid="home-title-text">Home</span>
          </>
        }
      />
      <p className="form-hint" data-testid="home-layout-source">
        Layout: built-in default (preview)
      </p>
      {widgetIds.includes("tools") ? (
        <Panel headingId="home-tools" title="Tools">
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
