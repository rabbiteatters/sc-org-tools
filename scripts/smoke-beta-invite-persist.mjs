/**
 * Prove beta invite rows survive a PGlite process restart (on-disk dir).
 * Run: node scripts/smoke-beta-invite-persist.mjs
 *
 * Mirrors src/lib/db.ts startLocal: apply migrations, insert an invite,
 * close, reopen the same directory, assert the row is still there.
 * Ephemeral in-memory PGlite (no data dir) is also checked to document
 * the wipe path the live slots must avoid.
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(import.meta.dirname, "..");
const migrationsDir = join(root, "migrations");

async function migrationFiles() {
  return (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

async function applyMigrations(db) {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await db.query("select name from schema_migrations")).rows.map((r) => r.name),
  );
  for (const file of (await migrationFiles()).filter((f) => !done.has(f))) {
    await db.transaction(async (tx) => {
      await tx.exec(await readFile(join(migrationsDir, file), "utf8"));
      await tx.query("insert into schema_migrations (name) values ($1)", [file]);
    });
  }
}

const code = `BETA-PERS-${Date.now().toString(36).toUpperCase().slice(-4)}`;
const dataDir = await mkdtemp(join(tmpdir(), "sc-org-beta-invite-"));

try {
  {
    const db = new PGlite(dataDir);
    await applyMigrations(db);
    await db.query(
      `insert into beta_invite_codes (
         id, code, label, max_redemptions, access_duration_seconds, created_by
       ) values ($1, $2, $3, $4, $5, $6)`,
      ["persist-smoke", code, "persist-smoke", null, 86400, "211511588409049088"],
    );
    await db.query(
      `insert into beta_access_grants (
         discord_id, invite_code_id, granted_at, expires_at, revoked_at
       ) values ($1, $2, now(), now() + interval '1 day', null)`,
      ["999000111222333444", "persist-smoke"],
    );
    await db.close();
  }

  {
    const db = new PGlite(dataDir);
    await applyMigrations(db);
    const invites = await db.query(
      `select code, access_duration_seconds from beta_invite_codes where code = $1`,
      [code],
    );
    assert.equal(invites.rows.length, 1, "invite code should survive restart");
    assert.equal(invites.rows[0].access_duration_seconds, 86400);
    const grants = await db.query(
      `select discord_id from beta_access_grants
       where invite_code_id = $1 and revoked_at is null
         and (expires_at is null or expires_at > now())`,
      ["persist-smoke"],
    );
    assert.equal(grants.rows.length, 1, "active grant should survive restart");
    await db.close();
  }

  // Document the ephemeral path: in-memory PGlite loses rows when the process ends.
  {
    const mem = new PGlite();
    await applyMigrations(mem);
    await mem.query(
      `insert into beta_invite_codes (
         id, code, label, max_redemptions, access_duration_seconds, created_by
       ) values ($1, $2, null, null, null, $3)`,
      ["ephemeral", "BETA-EPHEMERAL-1", "211511588409049088"],
    );
    const before = await mem.query(`select count(*)::int as n from beta_invite_codes`);
    assert.equal(before.rows[0].n, 1);
    await mem.close();
    const mem2 = new PGlite();
    await applyMigrations(mem2);
    const after = await mem2.query(`select count(*)::int as n from beta_invite_codes`);
    assert.equal(after.rows[0].n, 0, "in-memory PGlite must not retain invites");
    await mem2.close();
  }

  console.log(
    JSON.stringify({
      ok: true,
      smoke: "beta-invite-persist",
      dataDir,
      code,
      note: "on-disk PGlite keeps invites; in-memory does not",
    }),
  );
} finally {
  await rm(dataDir, { recursive: true, force: true });
}
