/**
 * Smoke checks for homepage widget layout resolution + rank gating helpers.
 * Run: node --experimental-strip-types scripts/smoke-home-widgets.mjs
 * (or via tsx if available — this file inlines the pure helpers to stay Node-plain)
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const migrations = readdirSync(resolve("migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
assert.ok(
  migrations.includes("018_home_widgets.sql"),
  "migration 018_home_widgets.sql should exist",
);

const sql = readFileSync(resolve("migrations/018_home_widgets.sql"), "utf8");
assert.match(sql, /member_home_layouts/);
assert.match(sql, /org_announcements/);
assert.match(sql, /home_layout/);

/** Mirrors src/lib/home-widgets.ts for a Node-plain smoke (no TS loader). */
const CATALOG = [
  { id: "announcements", orgOnly: true },
  { id: "tools" },
  { id: "org_brief", orgOnly: true },
  { id: "recent" },
  { id: "account" },
  { id: "manage_link", orgOnly: true },
];

function catalogForScope(scope) {
  return CATALOG.filter((item) => scope === "org" || !item.orgOnly);
}

function defaultHomeLayout(scope) {
  const ids =
    scope === "org"
      ? ["announcements", "tools", "org_brief", "recent", "manage_link"]
      : ["tools", "recent", "account"];
  const allowed = new Set(catalogForScope(scope).map((item) => item.id));
  return {
    widgets: ids.filter((id) => allowed.has(id)).map((id) => ({ id, enabled: true })),
  };
}

function normalizeHomeLayout(raw, scope) {
  const allowed = catalogForScope(scope).map((item) => item.id);
  const allowedSet = new Set(allowed);
  const seen = new Set();
  const widgets = [];
  const source = raw && typeof raw === "object" && Array.isArray(raw.widgets) ? raw.widgets : [];
  for (const entry of source) {
    if (!entry || typeof entry !== "object") continue;
    const id = entry.id;
    if (!allowedSet.has(id) || seen.has(id)) continue;
    seen.add(id);
    widgets.push({ id, enabled: Boolean(entry.enabled) });
  }
  for (const id of allowed) {
    if (seen.has(id)) continue;
    const fallback = defaultHomeLayout(scope).widgets.find((item) => item.id === id);
    widgets.push({ id, enabled: fallback?.enabled ?? false });
  }
  return { widgets };
}

function resolveHomeLayout({ scope, personalLayout, orgDefaultLayout = null }) {
  if (scope === "personal") {
    if (personalLayout != null) {
      return {
        layout: normalizeHomeLayout(personalLayout, "personal"),
        source: "personal",
        hasPersonalOverride: true,
      };
    }
    return {
      layout: defaultHomeLayout("personal"),
      source: "builtin",
      hasPersonalOverride: false,
    };
  }
  if (personalLayout != null) {
    return {
      layout: normalizeHomeLayout(personalLayout, "org"),
      source: "personal",
      hasPersonalOverride: true,
    };
  }
  if (orgDefaultLayout != null) {
    return {
      layout: normalizeHomeLayout(orgDefaultLayout, "org"),
      source: "org_default",
      hasPersonalOverride: false,
    };
  }
  return {
    layout: defaultHomeLayout("org"),
    source: "builtin",
    hasPersonalOverride: false,
  };
}

const personal = resolveHomeLayout({ scope: "personal", personalLayout: null });
assert.equal(personal.source, "builtin");
assert.ok(personal.layout.widgets.some((w) => w.id === "tools" && w.enabled));
assert.ok(!personal.layout.widgets.some((w) => w.id === "announcements"));

// Personal must ignore org default even if one is supplied (regression: org on personal home).
const personalIgnoresOrg = resolveHomeLayout({
  scope: "personal",
  personalLayout: null,
  orgDefaultLayout: {
    widgets: [
      { id: "announcements", enabled: true },
      { id: "org_brief", enabled: true },
      { id: "tools", enabled: false },
    ],
  },
});
assert.equal(personalIgnoresOrg.source, "builtin");
assert.ok(!personalIgnoresOrg.layout.widgets.some((w) => w.id === "announcements"));
assert.ok(personalIgnoresOrg.layout.widgets.some((w) => w.id === "tools" && w.enabled));

const orgBuiltin = resolveHomeLayout({ scope: "org", personalLayout: null });
assert.equal(orgBuiltin.source, "builtin");
assert.ok(orgBuiltin.layout.widgets.some((w) => w.id === "announcements" && w.enabled));

const orgDefault = resolveHomeLayout({
  scope: "org",
  personalLayout: null,
  orgDefaultLayout: {
    widgets: [
      { id: "tools", enabled: true },
      { id: "announcements", enabled: false },
    ],
  },
});
assert.equal(orgDefault.source, "org_default");
assert.equal(
  orgDefault.layout.widgets.find((w) => w.id === "announcements")?.enabled,
  false,
);

const override = resolveHomeLayout({
  scope: "org",
  personalLayout: { widgets: [{ id: "recent", enabled: true }] },
  orgDefaultLayout: { widgets: [{ id: "tools", enabled: true }] },
});
assert.equal(override.source, "personal");
assert.equal(override.hasPersonalOverride, true);

/** Star levels 4–5 (not filter indices 4–5). */
function canEditHomepage({ isOwner, topTwo, rankLevel }) {
  if (isOwner || topTwo) return true;
  return typeof rankLevel === "number" && rankLevel >= 4;
}

assert.equal(canEditHomepage({ isOwner: true, topTwo: false, rankLevel: 0 }), true);
assert.equal(canEditHomepage({ isOwner: false, topTwo: true, rankLevel: 1 }), true);
assert.equal(canEditHomepage({ isOwner: false, topTwo: false, rankLevel: 5 }), true);
assert.equal(canEditHomepage({ isOwner: false, topTwo: false, rankLevel: 4 }), true);
assert.equal(canEditHomepage({ isOwner: false, topTwo: false, rankLevel: 3 }), false);
// Filter index 4 → star level 2 — must NOT grant homepage edit by itself.
assert.equal(canEditHomepage({ isOwner: false, topTwo: false, rankLevel: 2 }), false);

console.log("smoke-home-widgets: ok");
