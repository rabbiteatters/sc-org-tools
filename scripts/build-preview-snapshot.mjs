#!/usr/bin/env node
/**
 * Regenerates the static-preview catalog snapshots in preview/data/*.json.
 *
 * Start a dev/prod server with SCMDB enrichment disabled, then point this
 * script at it:
 *
 *   SCMDB_ENRICHMENT=0 npx next dev -p 3101
 *   node scripts/build-preview-snapshot.mjs http://127.0.0.1:3101
 *
 * Only UEX + Star Citizen Wiki data is stored. SCMDB (CC BY-NC-ND 4.0) data is
 * never included: the script refuses payloads that report an SCMDB version.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const outDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "preview",
  "data",
);
const MAX_DESCRIPTION = 600;
const takenAt = new Date().toISOString();
const day = takenAt.slice(0, 10);

async function load(name) {
  const response = await fetch(`${base}/api/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const body = await response.json();
  if (body.source === "fallback") {
    throw new Error(`${name}: upstream unavailable, server returned bundled fallback`);
  }
  return body;
}

function clip(text) {
  if (typeof text !== "string" || text.length <= MAX_DESCRIPTION) return text;
  return `${text.slice(0, MAX_DESCRIPTION).trimEnd()}…`;
}

async function write(name, payload) {
  const file = path.join(outDir, `${name}.json`);
  await writeFile(file, JSON.stringify(payload));
  console.log(`${name}.json  ${(JSON.stringify(payload).length / 1024).toFixed(0)} KB`);
}

await mkdir(outDir, { recursive: true });

const minables = await load("minables");
await write("minables", {
  ...minables,
  source: "cached",
  fetchedAt: takenAt,
  statusMessage: `Preview snapshot of UEX extractables (${minables.count}) taken ${day}.`,
});

const craft = await load("craft-catalog");
const recipes = craft.recipes.map((recipe) => ({
  id: recipe.id,
  name: recipe.name,
  kind: recipe.kind,
  description: recipe.description,
  materials: recipe.materials.map((m) => [m.material_name, m.quantity_per_craft]),
}));
await write("craft-catalog", {
  source: "cached",
  providers: craft.providers,
  fetchedAt: takenAt,
  statusMessage: `Preview snapshot of Star Citizen Wiki (${craft.counts.wikelo} Wikelo, ${craft.counts.blueprints} blueprints) taken ${day}.`,
  counts: { ...craft.counts, local: 0, total: recipes.length },
  recipes,
});

const factions = await load("factions");
await write("factions", {
  ...factions,
  source: "cached",
  fetchedAt: takenAt,
  statusMessage: `Preview snapshot of Star Citizen Wiki (${factions.counts.factions} reputation factions, ${factions.missionKinds.length} mission kinds) taken ${day}.`,
});

const scmdb = await load("scmdb-catalog");
if (scmdb.scmdbVersion) {
  throw new Error(
    "scmdb-catalog includes SCMDB enrichment; restart the server with SCMDB_ENRICHMENT=0",
  );
}
await write("scmdb-catalog", {
  ...scmdb,
  source: "cached",
  fetchedAt: takenAt,
  statusMessage: `Preview snapshot of the Star Citizen Wiki index (${scmdb.counts.missions} merged of ${scmdb.counts.missionRows} rows, ${scmdb.counts.blueprints} blueprints, ${scmdb.counts.linkedPairs} links) taken ${day}. SCMDB enrichment is omitted.`,
  attribution:
    "Preview snapshot: Star Citizen Wiki data only. SCMDB (CC BY-NC-ND 4.0) enrichment is omitted from the static preview and is never redistributed.",
  scmdbVersion: null,
  missions: scmdb.missions.map((mission) => ({
    ...mission,
    description: clip(mission.description),
  })),
});
