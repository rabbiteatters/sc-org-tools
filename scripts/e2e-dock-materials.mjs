/**
 * Dock materials check (static preview): every material has two states,
 * unrefined (raw/ore) and refined, and the dock groups them consistently.
 * Also checks the phone layout: equal cell heights, quality and quantity on
 * one line, no overflow.
 *
 *   BASE_URL=http://127.0.0.1:3201/sc-org-tools node scripts/e2e-dock-materials.mjs
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:4173/sc-org-tools");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const fail = (message) => {
  throw new Error(message);
};

try {
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  const dock = page.getByTestId("stock-lists");
  await dock.waitFor();
  const cells = dock.locator("li.stock-cell");
  const read = () =>
    cells.evaluateAll((items) =>
      items.map((item) => ({
        name: item.querySelector(".stock-name")?.getAttribute("aria-label") ?? "",
        title: item.querySelector(".stock-name")?.getAttribute("title") ?? "",
        empty: item.classList.contains("stock-cell-empty"),
        raw: !!item.querySelector(".stock-raw"),
      })),
    );
  const modeButton = (label) =>
    dock.getByTestId("stock-mode").getByRole("button", { name: label, exact: true });

  const byMode = {};
  for (const [key, label] of [["mixed", "Mixed"], ["unrefined", "Unrefined"], ["refined", "Refined"]]) {
    await modeButton(label).click();
    byMode[key] = await read();
  }
  await modeButton("Mixed").click();

  const [minablesData, catalogData] = await Promise.all(
    ["minables", "craft-catalog"].map((name) => fetch(`${base}/preview-data/${name}.json`).then((r) => r.json())),
  );
  const strip = (name) => name.replace(/\s*\((ore|raw)\)\s*$/i, "").trim().toLowerCase();
  const minable = new Set(minablesData.materials.map((m) => strip(m.name)));
  const blueprintOnly = new Set(
    catalogData.recipes
      .filter((recipe) => recipe.kind === "blueprint")
      .flatMap((recipe) => recipe.materials.map(([name]) => strip(name)))
      .filter((name) => !minable.has(name)),
  );
  const shown = new Set(byMode.mixed.map((r) => strip(r.name)));
  const missing = [...minable].filter((name) => !shown.has(name));
  if (missing.length) fail(`Dock is missing minable materials: ${missing.join(", ")}`);
  const extra = [...shown].filter((name) => !minable.has(name));
  if (extra.length) fail(`Dock should list only minable materials, also found: ${extra.join(", ")}`);
  if (!blueprintOnly.has("pressurized ice") || shown.has("pressurized ice")) {
    fail("Blueprint-only materials such as Pressurized Ice must not be in the dock");
  }

  const search = dock.getByTestId("stock-search");
  await search.click();
  await search.pressSequentially("quan");
  const first = dock.getByTestId("stock-suggestion").first();
  const firstText = (await first.locator(".suggest-text").innerText()).trim();
  if (!/^quan/i.test(firstText) || !byMode.mixed.some((r) => r.name.toLowerCase() === firstText.toLowerCase())) {
    fail(`Search should recommend the best match first, got "${firstText}"`);
  }
  if (!(await first.locator(".suggest-chip").innerText()).trim()) fail("Recommendations should start with a type chip");
  if ((await search.inputValue()) !== "quan") fail("Recommending must not rewrite what was typed");
  await search.press("Enter");
  const accepted = await search.inputValue();
  if (accepted.toLowerCase() !== `${firstText.toLowerCase()} `) fail(`Enter should take the recommendation, got "${accepted}"`);
  await search.fill("");
  const searchBox = await search.boundingBox();
  const bandsBox = await dock.getByTestId("stock-bands-toggle").boundingBox();
  const dockBox = await dock.boundingBox();
  if (Math.abs(searchBox.y - bandsBox.y) > 12) fail("Bands should sit on the search row");
  const minimizeBox = await dock.getByTestId("stock-minimize").boundingBox().catch(() => null);
  const lastBox = minimizeBox ?? bandsBox;
  if (dockBox.x + dockBox.width - (lastBox.x + lastBox.width) > 24 || bandsBox.x - (searchBox.x + searchBox.width) > 24) {
    fail("Search should span the row up to the Bands button");
  }

  await search.fill("");
  await search.pressSequentially("legen");
  await search.press("Enter");
  if ((await search.inputValue()).trim().toLowerCase() !== "legendary") fail("Enter should take a rarity recommendation");
  const legendaryCells = await dock.locator("li.stock-cell").evaluateAll((items) =>
    items.map((item) => item.className.match(/rarity-badge-(\w+)/)?.[1]),
  );
  if (legendaryCells.length < 1 || legendaryCells.some((r) => r !== "legendary")) {
    fail(`Rarity search should only list legendary materials: ${legendaryCells}`);
  }
  await search.fill("");

  const cellInfo = () =>
    dock.locator("li.stock-cell").evaluateAll((items) =>
      items.map((item) => ({
        rarity: item.className.match(/rarity-badge-(\w+)/)?.[1],
        quality: Number(item.querySelector(".stock-q")?.textContent?.replace(/\D/g, "") || NaN),
      })),
    );
  const rangeCases = [
    ["rare+", (c) => ["epic", "legendary"].includes(c.rarity)],
    ["rare++", (c) => ["rare", "epic", "legendary"].includes(c.rarity)],
    [">=rare", (c) => ["rare", "epic", "legendary"].includes(c.rarity)],
    ["<rare", (c) => ["common", "uncommon"].includes(c.rarity)],
    ["rare-", (c) => ["common", "uncommon"].includes(c.rarity)],
    ["rare--", (c) => ["common", "uncommon", "rare"].includes(c.rarity)],
    ["common-uncommon", (c) => ["common", "uncommon"].includes(c.rarity)],
    ["+rare", (c) => ["epic", "legendary"].includes(c.rarity)],
    ["++rare", (c) => ["rare", "epic", "legendary"].includes(c.rarity)],
    ["-rare", (c) => ["common", "uncommon"].includes(c.rarity)],
    ["--rare", (c) => ["common", "uncommon", "rare"].includes(c.rarity)],
    ["+900", (c) => c.quality > 900],
    ["-800", (c) => c.quality < 800],
    ["900+", (c) => c.quality > 900],
    ["900++", (c) => c.quality >= 900],
    ["800-", (c) => c.quality < 800],
    ["800--", (c) => c.quality <= 800],
    [">900", (c) => c.quality > 900],
    ["<=800", (c) => c.quality <= 800],
    ["700-900", (c) => c.quality >= 700 && c.quality <= 900],
    ["b5+", (c) => c.quality >= 900],
    ["b5++", (c) => c.quality >= 800],
    ["epic+900++", (c) => ["epic", "legendary"].includes(c.rarity) && c.quality >= 900],
    ["epic + 900++", (c) => ["epic", "legendary"].includes(c.rarity) && c.quality >= 900],
    ["epic+b5++", (c) => ["epic", "legendary"].includes(c.rarity) && c.quality >= 800],
    ["epic++ 900++", (c) => ["epic", "legendary"].includes(c.rarity) && c.quality >= 900],
  ];
  const gemMarks = () =>
    dock.locator("li.stock-cell").evaluateAll((items) => items.map((item) => !!item.querySelector(".stock-gem")));
  for (const term of ["common + uncommon", "common+uncommon", "common, uncommon", "common,uncommon", "common ,uncommon"]) {
    await search.fill(term);
    const seen = new Set((await cellInfo()).map((c) => c.rarity));
    if (seen.size !== 2 || !seen.has("common") || !seen.has("uncommon")) {
      fail(`"${term}" should list common and uncommon, got ${[...seen]}`);
    }
  }
  await search.fill("rare + epic + legendary");
  const unionRarities = new Set((await cellInfo()).map((c) => c.rarity));
  if (unionRarities.size !== 3) fail(`Three-way + should union rarities, got ${[...unionRarities]}`);
  await search.fill("epic, 900++");
  const commaMixed = await cellInfo();
  if (commaMixed.length < 1 || commaMixed.some((c) => !["epic", "legendary"].includes(c.rarity) || !(c.quality >= 900))) {
    fail("Comma between different kinds should require both");
  }
  for (const term of ["common and uncommon", "common & uncommon"]) {
    await search.fill(term);
    const seen = new Set((await cellInfo()).map((c) => c.rarity));
    if (seen.size !== 2) fail(`"${term}" should join like +`);
  }
  await search.fill("legendary or >900");
  const orRows = await cellInfo();
  const orLegendary = orRows.filter((c) => c.rarity === "legendary").length;
  const orHigh = orRows.filter((c) => c.quality > 900).length;
  if (orRows.some((c) => c.rarity !== "legendary" && !(c.quality > 900)) || !orLegendary || !orHigh) {
    fail("or should union different kinds");
  }
  await search.fill("legendary | >900");
  if ((await cellInfo()).length !== orRows.length) fail("| should equal or");
  await search.fill("not common");
  const notCommon = await cellInfo();
  if (!notCommon.length || notCommon.some((c) => c.rarity === "common")) fail("not should negate a term");
  await search.fill("!common");
  if ((await cellInfo()).length !== notCommon.length) fail("! should equal not");
  await search.fill("not common + uncommon");
  if ((await cellInfo()).some((c) => ["common", "uncommon"].includes(c.rarity))) fail("not should negate a joined group");
  await search.fill("gems not legendary");
  const gemNot = await cellInfo();
  const gemNotMarks = await gemMarks();
  if (!gemNot.length || gemNot.some((c) => c.rarity === "legendary") || gemNotMarks.some((m) => !m)) fail("gems not legendary");
  await search.fill("not gems");
  if ((await gemMarks()).some((m) => m)) fail("not gems should hide gems");
  await search.fill("common uncommon");
  if ((await cellInfo()).length !== 0) fail("Space-separated rarity words should still all have to match");
  await search.fill("");
  for (const [term, expectGem] of [["gems", true], ["gem", true], ["ore", false], ["ores", false]]) {
    await search.fill(term);
    const marks = await gemMarks();
    if (marks.length < 1 || marks.some((mark) => mark !== expectGem)) {
      fail(`"${term}" should list only ${expectGem ? "gems" : "ore"}`);
    }
  }
  await search.fill("gems rare++");
  const gemRare = await cellInfo();
  if (gemRare.some((c) => !["rare", "epic", "legendary"].includes(c.rarity))) fail("gems + rarity range should combine");
  for (const [term, ok] of rangeCases) {
    await search.fill(term);
    const cellsNow = await cellInfo();
    if (cellsNow.length < 1) fail(`Range "${term}" matched nothing`);
    const bad = cellsNow.filter((c) => !ok(c));
    if (bad.length) fail(`Range "${term}" let through ${JSON.stringify(bad[0])}`);
  }
  await search.fill("");

  const bandsToggle = dock.getByTestId("stock-bands-toggle");
  if (await dock.getByTestId("stock-band-ref").count()) fail("Band reference should start closed");
  if ((await bandsToggle.getAttribute("aria-expanded")) !== "false") fail("Bands toggle should start collapsed");
  await bandsToggle.click();
  const bandRef = dock.getByTestId("stock-band-ref");
  const bandItems = await bandRef.locator("li").allInnerTexts();
  if (bandItems.length !== 8 || !/B1[\s\S]*0–399/.test(bandItems[0]) || !/B8[\s\S]*999–1000/.test(bandItems[7])) {
    fail(`Band reference wrong: ${JSON.stringify(bandItems)}`);
  }
  const readBandRef = () =>
    bandRef.evaluate((list) => {
      const items = [...list.querySelectorAll("li")];
      const tops = new Set(items.map((li) => Math.round(li.getBoundingClientRect().top)));
      const colors = items.map((li) => getComputedStyle(li.querySelector(".band-badge")).color);
      const hue = (css) => {
        const [r, g, b] = css.match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) / 255);
        const max = Math.max(r, g, b);
        const d = max - Math.min(r, g, b);
        if (!d) return 0;
        const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return Math.round(((h * 60) + 360) % 360);
      };
      return {
        lines: tops.size,
        height: Math.round(list.getBoundingClientRect().height),
        distinct: new Set(colors).size,
        hues: colors.map(hue),
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
  for (const theme of ["dark", "light"]) {
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const ref = await readBandRef();
      const label = `${theme} ${width}px ${JSON.stringify(ref)}`;
      if (width >= 1000 ? ref.lines !== 1 || ref.height > 40 : ref.lines > 3) fail(`Band reference should stay compact: ${label}`);
      if (ref.distinct !== 8) fail(`Band colours should all differ: ${label}`);
      if (ref.pageOverflow) fail(`Band reference should not widen the page: ${label}`);
      const sorted = ref.hues.every((h, i) => i === 0 || h >= ref.hues[i - 1] + 8 || (i === 1 && h >= ref.hues[0] + 8));
      if (!sorted || ref.hues[0] > 15 || ref.hues[7] < 125 || ref.hues[7] > 175) {
        fail(`Band colours should run from red to green in order: ${label}`);
      }
    }
  }
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.setViewportSize({ width: 1280, height: 1000 });
  await bandsToggle.click();
  if (await bandRef.count()) fail("Band reference should close again");

  const names = (rows) => rows.map((row) => row.name);
  const mixedNames = names(byMode.mixed);
  if (new Set(mixedNames).size !== mixedNames.length) fail("Duplicate materials in Mixed");
  for (const name of mixedNames) {
    if (/\(\s*(ore|raw)\s*\)/i.test(name)) fail(`Variant not grouped under its base name: ${name}`);
  }
  for (const name of mixedNames.filter((n) => /\(\s*pure\s*\)$/i.test(n))) {
    const plain = name.replace(/\s*\(\s*pure\s*\)$/i, "");
    if (!mixedNames.includes(plain)) fail(`${plain} should be listed next to ${name}`);
    const cell = dock.locator(`.stock-name[aria-label="${name}"]`);
    if ((await cell.locator(".stock-pure").count()) !== 1) fail(`${name} needs a PURE tag`);
    if ((await dock.locator(`.stock-name[aria-label="${plain}"] .stock-pure`).count()) !== 0) {
      fail(`${plain} must not carry the PURE tag`);
    }
  }
  if (!mixedNames.includes("Carinite (Pure)")) fail("Carinite (Pure) should be its own material in the dock");

  const inMixed = new Set(mixedNames);
  const union = new Set([...names(byMode.unrefined), ...names(byMode.refined)]);
  for (const name of union) if (!inMixed.has(name)) fail(`${name} is in a mode list but not in Mixed`);
  for (const name of inMixed) if (!union.has(name)) fail(`${name} has neither an unrefined nor a refined form`);
  if (byMode.refined.some((row) => row.raw)) fail("Refined mode must not show RAW cells");
  if (byMode.unrefined.some((row) => row.raw)) fail("Unrefined mode must not show RAW tags");
  if (byMode.unrefined.some((row) => /Unrefined only/.test(row.title))) {
    fail("Unrefined mode should not use the Mixed fallback hint");
  }

  const stocked = (rows) => new Set(rows.filter((row) => !row.empty).map((row) => row.name));
  const refinedStocked = stocked(byMode.refined);
  const unrefinedStocked = stocked(byMode.unrefined);
  const mixedRaw = new Set(byMode.mixed.filter((row) => row.raw).map((row) => row.name));
  const mixedStocked = stocked(byMode.mixed);
  for (const name of mixedRaw) {
    if (refinedStocked.has(name)) fail(`${name} has refined stock but shows RAW in Mixed`);
    if (!unrefinedStocked.has(name)) fail(`${name} shows RAW in Mixed without unrefined stock`);
  }
  for (const name of [...refinedStocked, ...unrefinedStocked]) {
    if (!mixedStocked.has(name)) fail(`${name} has stock but is greyed out in Mixed`);
  }
  for (const name of mixedStocked) {
    if (!refinedStocked.has(name) && !mixedRaw.has(name)) fail(`${name} is stocked in Mixed but in neither form`);
  }

  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await dock.getByTestId("stock-more").click().catch(() => {});
    const layout = await cells.evaluateAll((items) => {
      const heights = new Set(items.map((item) => Math.round(item.getBoundingClientRect().height)));
      let sameLine = 0;
      let stockedCells = 0;
      let overflow = 0;
      for (const item of items) {
        const box = item.getBoundingClientRect();
        const band = item.querySelector(".stock-band");
        const qty = item.querySelector(".stock-qty");
        if (item.classList.contains("stock-cell-empty")) continue;
        stockedCells += 1;
        const bandVisible = band && getComputedStyle(band).display !== "none";
        const bandBox = band?.getBoundingClientRect();
        const qtyBox = qty.getBoundingClientRect();
        if (!bandVisible || Math.abs(bandBox.top + bandBox.height / 2 - (qtyBox.top + qtyBox.height / 2)) < 4) sameLine += 1;
        if (qtyBox.right > box.right + 1 || qty.scrollWidth > qty.clientWidth + 1) overflow += 1;
      }
      return { heights: [...heights], sameLine, stockedCells, overflow };
    });
    if (layout.heights.length !== 1) fail(`Cells should share one height at ${width}px: ${layout.heights}`);
    if (layout.sameLine !== layout.stockedCells) fail(`Quality and quantity should share a line at ${width}px: ${JSON.stringify(layout)}`);
    if (layout.overflow) fail(`Quantity overflows at ${width}px: ${JSON.stringify(layout)}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const part of [".stock-qty", ".stock-quality", ".stock-name-text"]) {
    await page.evaluate(() => { location.hash = ""; });
    const cell = dock.locator("li.stock-cell:not(.stock-cell-empty)").first();
    const target = await cell.locator(".stock-name").getAttribute("href");
    await cell.scrollIntoViewIfNeeded();
    const box = await cell.locator(part).first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const hash = await page.evaluate(() => location.hash);
    if (hash !== target) fail(`Clicking ${part} should open ${target}, got ${hash}`);
  }
  console.log(JSON.stringify({
    ok: true,
    materials: mixedNames.length,
    refinedStocked: refinedStocked.size,
    unrefinedStocked: unrefinedStocked.size,
    rawInMixed: mixedRaw.size,
  }));
} finally {
  await browser.close();
}
