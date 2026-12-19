import { mkdir, readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

/**
 * Postgres URL for Discord accounts, RSI links, and beta invite/grant tables.
 * Live and beta should point this (or `DATABASE_URL` when this is unset) at the
 * same database so identity stays semi-linked. Slot tool data still uses
 * `DATABASE_URL` / this process's PGlite dir.
 */
function sharedDatabaseUrl(): string {
  return process.env.SHARED_DATABASE_URL?.trim() || databaseUrl;
}

/**
 * On-disk directory for embedded PGlite when `DATABASE_URL` is unset.
 * - Explicit `PGLITE_DATA_DIR` always wins (prefer an absolute path shared by
 *   prod + beta so invite codes / grants match across slots).
 * - Live slots (production NODE_ENV, or beta channel / `/beta` basePath)
 *   default to `./data/pglite` so Discord accounts, RSI handles, and beta
 *   invites survive `systemctl restart` / refresh rebuilds.
 * - Plain `next dev` without those signals stays in-memory unless
 *   `PGLITE_DATA_DIR` is set.
 */
function localDataDir(): string | null {
  const dir = process.env.PGLITE_DATA_DIR?.trim() ?? "";
  if (dir !== "") return resolve(/* turbopackIgnore: true */ dir);
  if (process.env.NODE_ENV === "production") return resolve("data/pglite");
  const channel = process.env.NEXT_PUBLIC_CHANNEL?.trim().toLowerCase() ?? "";
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim().replace(/\/$/, "");
  if (channel === "beta" || base === "/beta") {
    return resolve("data/pglite");
  }
  return null;
}

/**
 * PGlite dir for the shared identity store when Postgres is not configured.
 * `SHARED_PGLITE_DATA_DIR` lets a slot keep tool data in its own
 * `PGLITE_DATA_DIR` while reading accounts/invites from a shared path.
 * Two live processes must not open the same PGlite directory; use Postgres.
 */
function sharedLocalDataDir(): string | null {
  const dir = process.env.SHARED_PGLITE_DATA_DIR?.trim() ?? "";
  if (dir !== "") return resolve(/* turbopackIgnore: true */ dir);
  return localDataDir();
}

function sameResolvedDir(a: string | null, b: string | null): boolean {
  return a === b;
}

/**
 * Route handlers, pages and server actions can be bundled separately, so the
 * connection state lives on globalThis: otherwise each bundle would start its
 * own in-memory PGlite and a login written by a route handler would be
 * invisible to the pages.
 */
const shared = globalThis as typeof globalThis & {
  __scOrgPool?: pg.Pool;
  __scOrgLocal?: Promise<PGlite>;
  __scOrgSharedPool?: pg.Pool;
  __scOrgSharedLocal?: Promise<PGlite>;
};

/** Slot database: mining, storage, orgs, home layouts, and other tool tables. */
export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    shared.__scOrgPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await shared.__scOrgPool.query(text, params)).rows as T[];
  }
  shared.__scOrgLocal ??= startLocal(localDataDir()).catch((error: unknown) => {
    shared.__scOrgLocal = undefined;
    throw error;
  });
  return (await (await shared.__scOrgLocal).query<T>(text, params)).rows;
}

/**
 * Shared identity database: `member_accounts`, `beta_invite_codes`,
 * `beta_access_grants`. Falls back to the slot store when no shared URL/dir
 * is set, which keeps a single `npm run dev` process on one database.
 */
export async function sharedSql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const url = sharedDatabaseUrl();
  if (url !== "") {
    if (url === databaseUrl) return sql<T>(text, params);
    shared.__scOrgSharedPool ??= new pg.Pool({ connectionString: url, max: 5 });
    return (await shared.__scOrgSharedPool.query(text, params)).rows as T[];
  }

  const identityDir = sharedLocalDataDir();
  const slotDir = localDataDir();
  if (databaseUrl === "" && sameResolvedDir(identityDir, slotDir)) {
    return sql<T>(text, params);
  }

  shared.__scOrgSharedLocal ??= startLocal(identityDir).catch((error: unknown) => {
    shared.__scOrgSharedLocal = undefined;
    throw error;
  });
  return (await (await shared.__scOrgSharedLocal).query<T>(text, params)).rows;
}

async function startLocal(dir: string | null): Promise<PGlite> {
  if (dir) await mkdir(dir, { recursive: true });
  const db = new PGlite(dir ?? undefined);
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (!dir) {
    for (const file of files) {
      await db.exec(await readFile(`migrations/${file}`, "utf8"));
    }
    return db;
  }
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).rows.map(
      (row) => row.name,
    ),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await db.transaction(async (tx) => {
      await tx.exec(await readFile(`migrations/${file}`, "utf8"));
      await tx.query("insert into schema_migrations (name) values ($1)", [file]);
    });
  }
  return db;
}
