import { getAppOrg } from "@/lib/auth/orgs";
import { sql } from "./db";
import { findRefinery } from "./refinery";

const BASE_LOCATION_KEY = "base_location";

/**
 * Default refinery for refining:
 * - Org view: that org’s `default_refinery_location` (else home if it is a refinery).
 * - Personal: legacy global `app_settings.base_location`.
 */
export async function getBaseLocation(orgSid?: string | null): Promise<string | null> {
  const sid = orgSid?.trim().toUpperCase() || null;
  if (sid) {
    const org = await getAppOrg(sid);
    if (!org) return null;
    if (org.defaultRefineryLocation) return org.defaultRefineryLocation;
    if (org.homeLocation && findRefinery(org.homeLocation)) return org.homeLocation;
    return null;
  }
  const rows = await sql<{ value: string | null }>(
    `select value from app_settings where key = $1`,
    [BASE_LOCATION_KEY],
  );
  return rows[0]?.value?.trim() || null;
}

/** Personal-mode base location (global). Org view uses per-org manage settings. */
export async function setBaseLocation(location: string | null): Promise<string | null> {
  const value = location?.trim() || null;
  if (value && !findRefinery(value)) {
    throw new Error(`${value} has no refinery, so it cannot be the base location.`);
  }
  const name = value ? (findRefinery(value)?.name ?? value) : null;
  if (name === null) {
    await sql(`delete from app_settings where key = $1`, [BASE_LOCATION_KEY]);
    return null;
  }
  await sql(
    `insert into app_settings (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [BASE_LOCATION_KEY, name],
  );
  return name;
}
