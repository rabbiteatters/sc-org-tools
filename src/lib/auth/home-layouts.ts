import { sql } from "@/lib/db";
import {
  normalizeHomeLayout,
  resolveHomeLayout,
  type HomeLayout,
  type HomeWidgetScope,
  type ResolvedHomeLayout,
} from "@/lib/home-widgets";
import { SID_PATTERN } from "@/lib/rsi/parse";

type LayoutRow = { layout: unknown };

function parseLayout(value: unknown): unknown | null {
  if (value == null) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  return value;
}

export async function getMemberHomeLayout(
  discordId: string,
  orgSid: string | null,
): Promise<HomeLayout | null> {
  const sid = orgSid?.trim().toUpperCase() || null;
  if (sid && !SID_PATTERN.test(sid)) return null;

  const rows = sid
    ? await sql<LayoutRow>(
        `select layout from member_home_layouts
         where discord_id = $1 and org_sid = $2`,
        [discordId, sid],
      )
    : await sql<LayoutRow>(
        `select layout from member_home_layouts
         where discord_id = $1 and org_sid is null`,
        [discordId],
      );

  const raw = parseLayout(rows[0]?.layout);
  if (raw == null) return null;
  return normalizeHomeLayout(raw, sid ? "org" : "personal");
}

export async function getOrgHomeLayout(orgSid: string): Promise<HomeLayout | null> {
  const sid = orgSid.trim().toUpperCase();
  if (!SID_PATTERN.test(sid)) return null;
  const rows = await sql<LayoutRow>(
    `select home_layout as layout from app_orgs where sid = $1`,
    [sid],
  );
  const raw = parseLayout(rows[0]?.layout);
  if (raw == null) return null;
  return normalizeHomeLayout(raw, "org");
}

export async function saveMemberHomeLayout(
  discordId: string,
  orgSid: string | null,
  layout: HomeLayout,
): Promise<{ ok: true; layout: HomeLayout } | { ok: false; error: string }> {
  const sid = orgSid?.trim().toUpperCase() || null;
  if (sid && !SID_PATTERN.test(sid)) {
    return { ok: false, error: "Invalid organisation SID." };
  }
  const scope: HomeWidgetScope = sid ? "org" : "personal";
  const normalized = normalizeHomeLayout(layout, scope);
  const payload = JSON.stringify(normalized);

  // Delete + insert: partial unique indexes are awkward with ON CONFLICT on PGlite.
  if (sid) {
    await sql(
      `delete from member_home_layouts where discord_id = $1 and org_sid = $2`,
      [discordId, sid],
    );
    await sql(
      `insert into member_home_layouts (discord_id, org_sid, layout, updated_at)
       values ($1, $2, $3::jsonb, now())`,
      [discordId, sid, payload],
    );
  } else {
    await sql(
      `delete from member_home_layouts where discord_id = $1 and org_sid is null`,
      [discordId],
    );
    await sql(
      `insert into member_home_layouts (discord_id, org_sid, layout, updated_at)
       values ($1, null, $2::jsonb, now())`,
      [discordId, payload],
    );
  }

  return { ok: true, layout: normalized };
}

export async function clearMemberHomeLayout(
  discordId: string,
  orgSid: string | null,
): Promise<{ ok: true; notice: string } | { ok: false; error: string }> {
  const sid = orgSid?.trim().toUpperCase() || null;
  if (sid && !SID_PATTERN.test(sid)) {
    return { ok: false, error: "Invalid organisation SID." };
  }

  if (sid) {
    await sql(
      `delete from member_home_layouts where discord_id = $1 and org_sid = $2`,
      [discordId, sid],
    );
    return { ok: true, notice: "Restored the organisation homepage default." };
  }

  await sql(
    `delete from member_home_layouts where discord_id = $1 and org_sid is null`,
    [discordId],
  );
  return { ok: true, notice: "Restored the built-in personal homepage." };
}

export async function saveOrgHomeLayout(
  orgSid: string,
  layout: HomeLayout,
): Promise<{ ok: true; layout: HomeLayout; notice: string } | { ok: false; error: string }> {
  const sid = orgSid.trim().toUpperCase();
  if (!SID_PATTERN.test(sid)) {
    return { ok: false, error: "Invalid organisation SID." };
  }
  const org = await sql<{ sid: string }>(`select sid from app_orgs where sid = $1`, [sid]);
  if (!org[0]) {
    return { ok: false, error: "Initialize the organisation before setting a homepage default." };
  }
  const normalized = normalizeHomeLayout(layout, "org");
  await sql(
    `update app_orgs
     set home_layout = $2::jsonb, updated_at = now()
     where sid = $1`,
    [sid, JSON.stringify(normalized)],
  );
  return {
    ok: true,
    layout: normalized,
    notice: "Organisation homepage default saved.",
  };
}

/**
 * @param orgSid Route org only (`/{ORG}/home`). Pass null for personal `/home`.
 * Do not pass `selected_org_sid` — personal home must not resolve org defaults.
 */
export async function resolveHomeLayoutForUser(opts: {
  discordId: string | null;
  orgSid: string | null;
}): Promise<ResolvedHomeLayout> {
  const sid = opts.orgSid?.trim().toUpperCase() || null;
  const scope: HomeWidgetScope = sid ? "org" : "personal";

  const [personal, orgDefault] = await Promise.all([
    opts.discordId
      ? getMemberHomeLayout(opts.discordId, sid)
      : Promise.resolve(null),
    // Only fetch org default when the route is org-scoped.
    sid ? getOrgHomeLayout(sid) : Promise.resolve(null),
  ]);

  return resolveHomeLayout({
    scope,
    personalLayout: personal,
    orgDefaultLayout: orgDefault,
  });
}
