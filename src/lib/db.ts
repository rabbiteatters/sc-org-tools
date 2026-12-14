import { mkdir, readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

/**
 * Dev-only persistence for the embedded database: when set (and DATABASE_URL
 * is not), PGlite keeps its files in this directory so linked handles and
 * stock survive restarts. It is ignored in production builds.
 */
function localDataDir(): string | null {
  const dir = process.env.PGLITE_DATA_DIR?.trim() ?? "";
  if (dir === "" || process.env.NODE_ENV === "production") return null;
  return resolve(dir);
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
};

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    shared.__scOrgPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await shared.__scOrgPool.query(text, params)).rows as T[];
  }
  shared.__scOrgLocal ??= startLocal().catch((error: unknown) => {
    shared.__scOrgLocal = undefined;
    throw error;
  });
  return (await (await shared.__scOrgLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const dir = localDataDir();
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
