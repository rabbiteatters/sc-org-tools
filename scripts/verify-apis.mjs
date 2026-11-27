/**
 * Quick check that UEX minables + Star Citizen Wiki craft catalog respond.
 * Run: node scripts/verify-apis.mjs
 */
const UEX = "https://api.uexcorp.uk/2.0/commodities";
const SCW_BP = "https://api.star-citizen.wiki/api/blueprints?page[size]=5";
const SCW_WK =
  "https://api.star-citizen.wiki/api/missions?filter[mission_giver]=Wikelo&page[size]=5";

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

console.log("verify-apis: ok");
