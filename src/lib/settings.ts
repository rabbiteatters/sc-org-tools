import { sql } from "./db";
import { findRefinery } from "./refinery";

const BASE_LOCATION_KEY = "base_location";

/** The org's base location (default refinery), or null when none is set. */
export async function getBaseLocation(): Promise<string | null> {
  const rows = await sql<{ value: string | null }>(
    `select value from app_settings where key = $1`,
    [BASE_LOCATION_KEY],
  );
  return rows[0]?.value?.trim() || null;
}

/** Saves the org base location; null clears it. Only refinery locations are accepted. */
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
