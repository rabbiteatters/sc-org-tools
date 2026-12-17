/**
 * Quick check that UEX minables + Star Citizen Wiki craft catalog respond.
 * Run: node scripts/verify-apis.mjs
 */
const UEX = "https://api.uexcorp.uk/2.0/commodities";
const SCW_BP = "https://api.star-citizen.wiki/api/blueprints?page[size]=5";
const SCW_WK =
  "https://api.star-citizen.wiki/api/missions?filter[mission_giver]=Wikelo&page[size]=5";
const SCW_FACTIONS =
  "https://api.star-citizen.wiki/api/factions?filter[has_reputation]=true&page[size]=5";

async function get(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return response.json();
}

const uex = await get(UEX);
if (uex.status !== "ok" || !Array.isArray(uex.data)) {
  throw new Error("UEX commodities response invalid");
}
const extractable = uex.data.filter((row) => row.is_extractable === 1);
console.log(`UEX commodities: ${uex.data.length} total, ${extractable.length} extractable`);
console.log(
  `  sample: ${extractable
    .slice(0, 5)
    .map((row) => row.name)
    .join(", ")}`,
);

const blueprints = await get(SCW_BP);
if (!Array.isArray(blueprints.data) || blueprints.data.length === 0) {
  throw new Error("SC Wiki blueprints empty");
}
const firstBp = blueprints.data[0];
console.log(
  `SC Wiki blueprints: page sample ${blueprints.data.length}, total ${blueprints.meta?.total ?? "?"}`,
);
console.log(
  `  sample: ${firstBp.output_name} (${firstBp.ingredients?.length ?? 0} ingredients)`,
);

const wikelo = await get(SCW_WK);
if (!Array.isArray(wikelo.data) || wikelo.data.length === 0) {
  throw new Error("SC Wiki Wikelo missions empty");
}
const withHaul = wikelo.data.filter(
  (mission) => Array.isArray(mission.hauling_summary) && mission.hauling_summary.length > 0,
);
console.log(
  `SC Wiki Wikelo missions: page sample ${wikelo.data.length}, total ${wikelo.meta?.total ?? "?"}, with hauling_summary ${withHaul.length}`,
);
console.log(`  sample: ${wikelo.data[0].title}`);

const factions = await get(SCW_FACTIONS);
if (!Array.isArray(factions.data) || factions.data.length === 0) {
  throw new Error("SC Wiki factions empty");
}
console.log(
  `SC Wiki factions (has_reputation): page sample ${factions.data.length}, total ${factions.meta?.total ?? "?"}`,
);
console.log(`  sample: ${factions.data[0].name}`);

const uexVersions = await get("https://api.uexcorp.uk/2.0/game_versions");
if (uexVersions.status !== "ok" || !uexVersions.data?.live) {
  throw new Error("UEX game_versions response invalid");
}
console.log(
  `UEX game_versions: live=${uexVersions.data.live} ptu=${uexVersions.data.ptu ?? "?"}`,
);

const scmdbVersions = await get(
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data/versions.json",
);
if (!Array.isArray(scmdbVersions) || scmdbVersions.length === 0) {
  throw new Error("SCMDB versions.json empty");
}
const liveBuild = scmdbVersions.find((row) => /-live\./.test(row.version ?? ""));
console.log(
  `SCMDB versions: ${scmdbVersions.length} rows, live=${liveBuild?.version ?? "?"}`,
);

console.log("verify-apis: ok");
