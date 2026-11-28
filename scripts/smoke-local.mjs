const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";

const min = await (await fetch(`${base}/api/minables`)).json();
const ore = (min.materials ?? []).filter((m) => m.form === "ore").length;
const refined = (min.materials ?? []).filter((m) => m.form === "refined").length;
console.log(
  `minables source=${min.source} count=${min.count} ore=${ore} refined=${refined} msg=${min.statusMessage}`,
);
if (!ore || !refined || ore + refined !== min.count) {
  console.error("minables form split missing or inconsistent", { ore, refined, count: min.count });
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
  homeHtml.includes("Ore (") &&
  homeHtml.includes("Refined (") &&
  homeHtml.includes(" ore / ") &&
  homeHtml.includes(" refined)");
console.log(
  `home ${home.status} dark=${homeHtml.includes('data-theme="dark"')} selector=${homeHtml.includes("material-selector")} status=${homeHtml.includes("minables-status")} formSplit=${homeFormOk}`,
);
if (!homeFormOk) {
  console.error("home missing ore/refined UI markers");
  process.exit(1);
}

const craft = await fetch(`${base}/craft`);
const craftHtml = await craft.text();
console.log(
  `craft ${craft.status} catalog=${craftHtml.includes("catalog-status")} wikelo=${craftHtml.includes("Wikelo")}`,
);

if (bad.length > 0) {
  console.error("bad recipe titles remain", bad.slice(0, 5));
  process.exit(1);
}
console.log("smoke-local: ok");
