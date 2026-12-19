import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function isBetaSlot(): boolean {
  if (env("NEXT_PUBLIC_CHANNEL").toLowerCase() === "beta") return true;
  const base = env("NEXT_PUBLIC_BASE_PATH").replace(/\/$/, "");
  return base === "/beta";
}

/** Read KEY=value from a dotenv-style file. Empty when missing. */
export function readEnvFileValue(file: string, key: string): string {
  let text = "";
  try {
    text = readFileSync(/* turbopackIgnore: true */ file, "utf8");
  } catch {
    return "";
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    if (line.slice(0, eq).trim() !== key) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value.trim();
  }
  return "";
}

function prodEnvCandidates(): string[] {
  const explicit = env("PROD_ENV_FILE");
  return [
    explicit,
    resolve(/* turbopackIgnore: true */ process.cwd(), "..", "sc-org-tools", ".env.production.local"),
    "/home/ubuntu/StarCitizen/sc-org-tools/.env.production.local",
  ].filter(Boolean);
}

/** Prod slot DATABASE_URL, used so beta invites stay on the live identity store. */
export function prodDatabaseUrl(): string {
  const fromEnv = env("PROD_DATABASE_URL");
  if (fromEnv) return fromEnv;
  for (const file of prodEnvCandidates()) {
    const value = readEnvFileValue(file, "DATABASE_URL");
    if (value) return value;
  }
  return "";
}

/**
 * Postgres URL for Discord accounts and beta invite/grant tables.
 * Explicit SHARED_DATABASE_URL wins. On the beta slot, fall back to prod's
 * DATABASE_URL so codes created on either site redeem on both. Otherwise use
 * this process DATABASE_URL.
 */
export function sharedDatabaseUrl(): string {
  const shared = env("SHARED_DATABASE_URL");
  if (shared) return shared;
  if (isBetaSlot()) {
    const prod = prodDatabaseUrl();
    if (prod) return prod;
  }
  return env("DATABASE_URL");
}
