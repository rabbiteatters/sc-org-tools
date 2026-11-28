const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";

const min = await (await fetch(`${base}/api/minables`)).json();
const raw = (min.materials ?? []).filter((m) => m.form === "raw").length;
const refined = (min.materials ?? []).filter((m) => m.form === "refined").length;
const gem = (min.materials ?? []).filter((m) => m.form === "gem").length;
const withRarity = (min.materials ?? []).filter(
  (m) => m.rarity && m.rarity !== "unknown",
).length;
console.log(
  `minables source=${min.source} count=${min.count} raw=${raw} refined=${refined} gem=${gem} rarityKnown=${withRarity} msg=${min.statusMessage}`,
);
if (!raw || !refined || !gem || raw + refined + gem !== min.count) {
  console.error("minables form split missing or inconsistent", {
    raw,
    refined,
    gem,
    count: min.count,
  });
  process.exit(1);
}
if (withRarity < 40) {
  console.error("expected most materials to have known rarity", { withRarity });
  process.exit(1);
}

const sampleGem = (min.materials ?? []).find((m) => m.name === "Hadanite");
if (!sampleGem || sampleGem.form !== "gem" || sampleGem.rarity !== "epic") {
  console.error("Hadanite should be gem / epic", sampleGem);
  process.exit(1);
}

const cat = await (await fetch(`${base}/api/craft-catalog`)).json();
const bad = (cat.recipes ?? []).filter(
  (x) =>
    /UNINITIALIZED|DO_NOT_USE|<=|=>/i.test(x.name ?? "") ||
    !(x.name ?? "").trim(),
);
console.log(
  `catalog source=${cat.source} total=${cat.counts?.total} bp=${cat.counts?.blueprints} wk=${cat.counts?.wikelo} badTitles=${bad.length}`,
);
console.log(
  `wikelo sample: ${(cat.recipes ?? [])
    .filter((r) => r.kind === "wikelo")
    .slice(0, 5)
    .map((r) => r.name)
    .join(" | ")}`,
);

const home = await fetch(`${base}/`);
const homeHtml = await home.text();
const homeFormOk =
  homeHtml.includes("form-filter-btn") &&
  homeHtml.includes("Raw (") &&
  homeHtml.includes("Refined (") &&
  homeHtml.includes("Gems (") &&
  homeHtml.includes(" raw / ") &&
  homeHtml.includes(" refined / ") &&
  homeHtml.includes(" gems)") &&
  homeHtml.includes("All rarities");
console.log(
  `home ${home.status} dark=${homeHtml.includes('data-theme="dark"')} selector=${homeHtml.includes("material-selector")} status=${homeHtml.includes("minables-status")} formSplit=${homeFormOk}`,
);
if (!homeFormOk) {
  console.error("home missing Raw/Refined/Gems/rarity UI markers");
  process.exit(1);
}

const craft = await fetch(`${base}/craft`);
const craftHtml = await craft.text();
console.log(
  `craft ${craft.status} catalog=${craftHtml.includes("catalog-status")} wikelo=${craftHtml.includes("Wikelo")}`,
);

const factions = await (await fetch(`${base}/api/factions`)).json();
console.log(
  `factions source=${factions.source} count=${factions.counts?.factions} withMissions=${factions.counts?.withMissions} kinds=${(factions.missionKinds ?? []).length}`,
);
if (!factions.counts?.factions) {
  console.error("factions catalog empty", factions.statusMessage);
  process.exit(1);
}

const rep = await fetch(`${base}/rep`);
const repHtml = await rep.text();
const repOk =
  rep.status === 200 &&
  repHtml.includes("Faction reputation") &&
  repHtml.includes("Who can run") &&
  repHtml.includes("Shared reputation ledger") &&
  repHtml.includes('href="/rep"');
console.log(
  `rep ${rep.status} brand=${repHtml.includes("Faction reputation")} query=${repHtml.includes("Who can run")} nav=${repHtml.includes("Faction rep")}`,
);
if (!repOk) {
  console.error("rep page missing expected markers");
  process.exit(1);
}

const scmdb = await (await fetch(`${base}/api/scmdb-catalog`)).json();
console.log(
  `scmdb source=${scmdb.source} missions=${scmdb.counts?.missions} blueprints=${scmdb.counts?.blueprints} links=${scmdb.counts?.linkedPairs}`,
);
if (
  !scmdb.counts?.missions ||
  !scmdb.counts?.blueprints ||
  scmdb.counts.missions < 50 ||
  scmdb.counts.blueprints < 50
) {
  console.error("scmdb catalog too small", scmdb.statusMessage);
  process.exit(1);
}

const catalogPage = await fetch(`${base}/catalog`);
const catalogHtml = await catalogPage.text();
const catalogOk =
  catalogPage.status === 200 &&
  (catalogHtml.includes("Missions & blueprints") ||
    catalogHtml.includes("Missions &amp; blueprints")) &&
  catalogHtml.includes("Catalog browser") &&
  catalogHtml.includes('href="/catalog"');
console.log(
  `catalog ${catalogPage.status} brand=${
    catalogHtml.includes("Missions & blueprints") ||
    catalogHtml.includes("Missions &amp; blueprints")
  } nav=${catalogHtml.includes(">Catalog<")}`,
);
if (!catalogOk) {
  console.error("catalog page missing expected markers");
  process.exit(1);
}

if (bad.length > 0) {
  console.error("bad recipe titles remain", bad.slice(0, 5));
  process.exit(1);
}
console.log("smoke-local: ok");
