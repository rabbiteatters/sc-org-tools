import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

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
  const db = new PGlite();
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  return db;
}
