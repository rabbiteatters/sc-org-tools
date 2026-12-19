/**
 * Same identity-DB resolution as src/lib/shared-identity-url.ts, for migrate.mjs.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function env(name) {
  return process.env[name]?.trim() ?? "";
}

function isBetaSlot() {
  if (env("NEXT_PUBLIC_CHANNEL").toLowerCase() === "beta") return true;
  return env("NEXT_PUBLIC_BASE_PATH").replace(/\/$/, "") === "/beta";
}

export function readEnvFileValue(file, key) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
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

export function loadEnvFile(file) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key || process.env[key]) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

export function prodDatabaseUrl() {
  const fromEnv = env("PROD_DATABASE_URL");
  if (fromEnv) return fromEnv;
  const files = [
    env("PROD_ENV_FILE"),
    resolve(process.cwd(), "..", "sc-org-tools", ".env.production.local"),
    "/home/ubuntu/StarCitizen/sc-org-tools/.env.production.local",
  ].filter(Boolean);
  for (const file of files) {
    const value = readEnvFileValue(file, "DATABASE_URL");
    if (value) return value;
  }
  return "";
}

export function sharedDatabaseUrl() {
  const shared = env("SHARED_DATABASE_URL");
  if (shared) return shared;
  if (isBetaSlot()) {
    const prod = prodDatabaseUrl();
    if (prod) return prod;
  }
  return env("DATABASE_URL");
}
