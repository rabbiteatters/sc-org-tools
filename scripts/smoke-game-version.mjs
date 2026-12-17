/**
 * Smoke checks for game version sources + wipe heuristic contract.
 * Run: node scripts/smoke-game-version.mjs
 */
import assert from "node:assert/strict";

function shortOf(version) {
  const match = version.trim().match(/^(\d+\.\d+(?:\.\d+)?)/);
  return match?.[1] ?? version.trim();
}

function majorOf(version) {
  const match = version.trim().match(/^(\d+)\./);
  return match?.[1] ?? null;
}

const CURATED = {
  "4.10.3-live.13220821": { wipe: false, wipeConfidence: "known" },
  "4.10.3": { wipe: false, wipeConfidence: "known" },
};

function resolve(fromVersion, toVersion) {
  const fromMajor = fromVersion ? majorOf(fromVersion) : null;
  const toMajor = majorOf(toVersion);
  if (fromMajor && toMajor && fromMajor !== toMajor) {
    return { wipe: true, wipeConfidence: "heuristic" };
  }
  const known = CURATED[toVersion.trim()] ?? CURATED[shortOf(toVersion)];
  if (known) return known;
  return { wipe: null, wipeConfidence: "unknown" };
}

assert.equal(resolve(null, "4.10.3-live.13220821").wipe, false);
assert.equal(resolve("4.10.3", "4.10.3-live.13220821").wipe, false);
assert.equal(resolve("3.24.0", "4.10.3-live.13220821").wipe, true);
assert.equal(resolve("4.10.3", "5.0.0-live.1").wipe, true);
assert.equal(resolve("4.10.3", "4.11.0-live.1").wipeConfidence, "unknown");

const uex = await fetch("https://api.uexcorp.uk/2.0/game_versions", {
  headers: { Accept: "application/json" },
});
assert.equal(uex.status, 200, "UEX game_versions should respond");
const uexBody = await uex.json();
assert.equal(uexBody.status, "ok");
assert.ok(uexBody.data?.live, "UEX live version present");

const scmdb = await fetch(
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data/versions.json",
  { headers: { Accept: "application/json" } },
);
assert.equal(scmdb.status, 200, "SCMDB versions.json mirror should respond");
const versions = await scmdb.json();
assert.ok(Array.isArray(versions) && versions.length > 0);
assert.ok(versions.some((row) => /-live\./.test(row.version ?? "")));

console.log(
  `smoke-game-version: ok (uex live=${uexBody.data.live}, scmdb=${versions.map((v) => v.version).join(", ")})`,
);
