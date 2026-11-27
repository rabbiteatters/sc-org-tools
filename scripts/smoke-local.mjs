const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";

const min = await (await fetch(`${base}/api/minables`)).json();
console.log(
  `minables source=${min.source} count=${min.count} msg=${min.statusMessage}`,
);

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
console.log(
  `home ${home.status} dark=${homeHtml.includes('data-theme="dark"')} selector=${homeHtml.includes("material-selector")} status=${homeHtml.includes("minables-status")}`,
);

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
