"use client";

import { useState } from "react";
import { HomeCustomizePanel } from "@/components/home-customize";
import type { HomeLayout } from "@/lib/home-widgets";

/** Customize button + expandable editor for the homepage layout. */
export function HomeCustomizeBlock({
  orgSid,
  layout,
  source,
  hasPersonalOverride,
}: {
  orgSid: string | null;
  layout: HomeLayout;
  source: "personal" | "org_default" | "builtin";
  hasPersonalOverride: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="home-customize-block">
      <div className="home-customize-toolbar">
        <p className="form-hint home-layout-source" data-testid="home-layout-source">
          Layout:{" "}
          {source === "personal"
            ? orgSid
              ? "your override"
              : "your personal layout"
            : source === "org_default"
              ? "organisation default"
              : "built-in default"}
        </p>
        <button
          type="button"
          className="btn-secondary"
          data-testid="home-customize-open"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Close customize" : "Customize"}
        </button>
      </div>
      <HomeCustomizePanel
        orgSid={orgSid}
        initialLayout={layout}
        source={source}
        hasPersonalOverride={hasPersonalOverride}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
