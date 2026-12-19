/**
 * Smoke checks for live/beta semi-linked identity storage.
 * Run: node scripts/smoke-shared-identity-db.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  readEnvFileValue,
  sharedDatabaseUrl,
} from "./shared-identity-url.mjs";

const dbSrc = readFileSync(resolve("src/lib/db.ts"), "utf8");
assert.match(dbSrc, /export async function sharedSql/);
assert.match(dbSrc, /sharedDatabaseUrl/);
assert.match(dbSrc, /SHARED_PGLITE_DATA_DIR/);
const identitySrc = readFileSync(resolve("src/lib/shared-identity-url.ts"), "utf8");
assert.match(identitySrc, /SHARED_DATABASE_URL/);
assert.match(identitySrc, /PROD_DATABASE_URL/);
assert.match(identitySrc, /sc-org-tools/);

for (const file of [
  "src/lib/auth/accounts.ts",
  "src/lib/auth/linking.ts",
  "src/lib/auth/beta-access.ts",
  "src/lib/auth/org-access.ts",
]) {
  const src = readFileSync(resolve(file), "utf8");
  assert.match(src, /sharedSql/, `${file} should use sharedSql`);
  assert.doesNotMatch(src, /import \{ sql \}/, `${file} should not import slot sql`);
}

for (const file of [
  "src/lib/auth/orgs.ts",
  "src/lib/mining.ts",
  "src/lib/auth/home-layouts.ts",
]) {
  const src = readFileSync(resolve(file), "utf8");
  assert.match(src, /import \{ sql \}/, `${file} should import slot sql`);
  assert.doesNotMatch(src, /sharedSql/, `${file} should stay on slot sql`);
}

const migrate = readFileSync(resolve("scripts/migrate.mjs"), "utf8");
assert.match(migrate, /sharedDatabaseUrl/);
assert.match(migrate, /loadEnvFile/);

async function applyMigrations(db) {
  const files = (await readdir("migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
}

const root = await mkdtemp(join(tmpdir(), "sc-shared-id-"));
const slotDir = join(root, "slot");
const identityDir = join(root, "identity");
await mkdir(slotDir, { recursive: true });
await mkdir(identityDir, { recursive: true });

const slot = new PGlite(slotDir);
const identity = new PGlite(identityDir);
try {
  await applyMigrations(slot);
  await applyMigrations(identity);

  await identity.query(
    `insert into beta_invite_codes (id, code, created_by)
     values ('inv-1', 'BETA-TEST-CODE', '211511588409049088')`,
  );
  await identity.query(
    `insert into member_accounts (id, discord_id, discord_username)
     values ('acct-1', '111', 'pilot')`,
  );

  const slotInvites = await slot.query(
    `select count(*)::int as n from beta_invite_codes`,
  );
  const idInvites = await identity.query(
    `select count(*)::int as n from beta_invite_codes`,
  );
  const slotAccounts = await slot.query(
    `select count(*)::int as n from member_accounts`,
  );
  const idAccounts = await identity.query(
    `select count(*)::int as n from member_accounts`,
  );
  assert.equal(slotInvites.rows[0].n, 0);
  assert.equal(idInvites.rows[0].n, 1);
  assert.equal(slotAccounts.rows[0].n, 0);
  assert.equal(idAccounts.rows[0].n, 1);
} finally {
  await slot.close();
  await identity.close();
}

const betaSlot = new PGlite(identityDir);
try {
  const seen = await betaSlot.query(
    `select code from beta_invite_codes where code = $1`,
    ["BETA-TEST-CODE"],
  );
  assert.equal(seen.rows[0]?.code, "BETA-TEST-CODE");
} finally {
  await betaSlot.close();
  await rm(root, { recursive: true, force: true });
}

const envRoot = await mkdtemp(join(tmpdir(), "sc-shared-env-"));
const prodEnv = join(envRoot, "prod.env");
await writeFile(
  prodEnv,
  "DATABASE_URL=postgres://example/sc_org_tools\n",
);
assert.equal(readEnvFileValue(prodEnv, "DATABASE_URL"), "postgres://example/sc_org_tools");

const previous = {
  NEXT_PUBLIC_CHANNEL: process.env.NEXT_PUBLIC_CHANNEL,
  SHARED_DATABASE_URL: process.env.SHARED_DATABASE_URL,
  DATABASE_URL: process.env.DATABASE_URL,
  PROD_ENV_FILE: process.env.PROD_ENV_FILE,
  PROD_DATABASE_URL: process.env.PROD_DATABASE_URL,
};
try {
  delete process.env.SHARED_DATABASE_URL;
  delete process.env.PROD_DATABASE_URL;
  process.env.NEXT_PUBLIC_CHANNEL = "beta";
  process.env.DATABASE_URL = "postgres://example/sc_org_tools_beta";
  process.env.PROD_ENV_FILE = prodEnv;
  assert.equal(sharedDatabaseUrl(), "postgres://example/sc_org_tools");
  process.env.SHARED_DATABASE_URL = "postgres://example/explicit";
  assert.equal(sharedDatabaseUrl(), "postgres://example/explicit");
} finally {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(envRoot, { recursive: true, force: true });
}

console.log("smoke-shared-identity-db: ok");
