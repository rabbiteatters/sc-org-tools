/**
 * Homepage widget catalog + layout resolution.
 *
 * Override model (org home):
 * - If the member saved an org-scoped layout → use it.
 * - Else if the org has a default layout → use that.
 * - Else → built-in defaults for the scope.
 * “Use org default” deletes the member’s org-scoped override.
 *
 * Personal `/home` always uses the member’s personal layout (or personal defaults).
 *
 * Ranks 4–5 means RSI star levels (`rank_level` 4 or 5), not filter indices.
 */

export type HomeWidgetId =
  | "tools"
  | "announcements"
  | "org_brief"
  | "recent"
  | "account"
  | "manage_link";

export type HomeWidgetEntry = {
  id: HomeWidgetId;
  enabled: boolean;
};

export type HomeLayout = {
  widgets: HomeWidgetEntry[];
};

export type HomeWidgetScope = "personal" | "org";

export type HomeWidgetMeta = {
  id: HomeWidgetId;
  label: string;
  description: string;
  /** Only meaningful on org-scoped home. */
  orgOnly?: boolean;
};

export const HOME_WIDGET_CATALOG: readonly HomeWidgetMeta[] = [
  {
    id: "announcements",
    label: "Announcements",
    description: "Pinned and recent org announcements.",
    orgOnly: true,
  },
  {
    id: "tools",
    label: "Tools",
    description: "Shortcuts to mining, storage, craft, catalog, and reputation.",
  },
  {
    id: "org_brief",
    label: "Org brief",
    description: "Org home location, refinery default, and hub link.",
    orgOnly: true,
  },
  {
    id: "recent",
    label: "Recent mining",
    description: "Your latest visible mining lots.",
  },
  {
    id: "account",
    label: "Account",
    description: "Sign-in and RSI verification status.",
  },
  {
    id: "manage_link",
    label: "Manage",
    description: "Jump to org manage (ranks, locations, homepage default).",
    orgOnly: true,
  },
] as const;

const PERSONAL_DEFAULT: HomeWidgetId[] = ["tools", "recent", "account"];
const ORG_DEFAULT: HomeWidgetId[] = [
  "announcements",
  "tools",
  "org_brief",
  "recent",
  "manage_link",
];

const ALL_IDS = new Set(HOME_WIDGET_CATALOG.map((item) => item.id));

export function catalogForScope(scope: HomeWidgetScope): HomeWidgetMeta[] {
  return HOME_WIDGET_CATALOG.filter((item) => scope === "org" || !item.orgOnly);
}

export function defaultHomeLayout(scope: HomeWidgetScope): HomeLayout {
  const ids = scope === "org" ? ORG_DEFAULT : PERSONAL_DEFAULT;
  const allowed = new Set(catalogForScope(scope).map((item) => item.id));
  return {
    widgets: ids
      .filter((id) => allowed.has(id))
      .map((id) => ({ id, enabled: true })),
  };
}

function isWidgetId(value: unknown): value is HomeWidgetId {
  return typeof value === "string" && ALL_IDS.has(value as HomeWidgetId);
}

/** Normalize stored JSON into a valid layout for the given scope. */
export function normalizeHomeLayout(
  raw: unknown,
  scope: HomeWidgetScope,
): HomeLayout {
  const allowed = catalogForScope(scope).map((item) => item.id);
  const allowedSet = new Set(allowed);
  const seen = new Set<HomeWidgetId>();
  const widgets: HomeWidgetEntry[] = [];

  const source =
    raw && typeof raw === "object" && Array.isArray((raw as HomeLayout).widgets)
      ? (raw as HomeLayout).widgets
      : [];

  for (const entry of source) {
    if (!entry || typeof entry !== "object") continue;
    const id = (entry as HomeWidgetEntry).id;
    if (!isWidgetId(id) || !allowedSet.has(id) || seen.has(id)) continue;
    seen.add(id);
    widgets.push({ id, enabled: Boolean((entry as HomeWidgetEntry).enabled) });
  }

  for (const id of allowed) {
    if (seen.has(id)) continue;
    const defaults = defaultHomeLayout(scope).widgets;
    const fallback = defaults.find((item) => item.id === id);
    widgets.push({ id, enabled: fallback?.enabled ?? false });
  }

  return { widgets };
}

export type ResolvedHomeLayout = {
  layout: HomeLayout;
  /** Where the active layout came from. */
  source: "personal" | "org_default" | "builtin";
  /** True when the member has an org-scoped override saved. */
  hasPersonalOverride: boolean;
};

/**
 * Resolve which layout to render for home.
 * Personal scope never uses org defaults (even if one is passed by mistake).
 * Org scope: personal override → org default → builtin.
 */
export function resolveHomeLayout(opts: {
  scope: HomeWidgetScope;
  personalLayout: unknown | null;
  orgDefaultLayout?: unknown | null;
}): ResolvedHomeLayout {
  const { scope, personalLayout, orgDefaultLayout = null } = opts;

  if (scope === "personal") {
    // Ignore orgDefaultLayout entirely — personal /home must not surface org homepage.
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

export function enabledWidgetIds(layout: HomeLayout): HomeWidgetId[] {
  return layout.widgets.filter((item) => item.enabled).map((item) => item.id);
}
