import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });

const dragRarity = async (page, from, to) => {
  const stop = (name) => page.getByTestId(`storage-filter-rarity-${name}`);
  if (!(await stop(from).isVisible())) await page.getByTestId("storage-filter-rarity").click();
  await page.mouse.move(0, 0);
  const lower = (await stop(from).boundingBox()).y > (await stop(to).boundingBox()).y ? from : to;
  await stop(lower).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const a = await stop(from).boundingBox();
  const b = await stop(to).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
};
const chipLayout = (page) =>
  page.locator("#storage .storage-row").evaluateAll((rows) => {
    const chips = rows.map((row) => row.querySelector(".rarity-chip")).filter(Boolean);
    const off = chips.map((chip) => {
      const range = document.createRange();
      range.selectNodeContents(chip);
      const text = range.getBoundingClientRect();
      const box = chip.getBoundingClientRect();
      return Math.abs(text.left + text.width / 2 - (box.left + box.width / 2));
    });
    const cols = [...document.querySelectorAll("#storage .storage-table thead th.num")].map((th) => th.getBoundingClientRect().width);
    return {
      widths: [...new Set(chips.map((chip) => Math.round(chip.getBoundingClientRect().width * 10) / 10))],
      maxOff: Math.max(...off),
      clipped: chips.some((chip) => chip.scrollWidth > chip.clientWidth + 1),
      cols: [...new Set(cols.map((width) => Math.round(width)))],
      count: chips.length,
      gap: (() => {
        const nums = [...document.querySelectorAll("#storage .storage-table thead th.num")];
        const next = nums.length ? nums[nums.length - 1].nextElementSibling : null;
        if (!next) return 0;
        return next.getBoundingClientRect().left + parseFloat(getComputedStyle(next).paddingLeft) - nums[nums.length - 1].getBoundingClientRect().right;
      })(),
    };
  });const pickFilter = async (page, testId, labels) => {
  await page.getByTestId(testId).click();
  const menu = page.locator(".multi-dd[data-open] .category-menu");
  await menu.waitFor();
  for (const label of labels) {
    await menu.locator(".category-option").filter({ hasText: new RegExp(`^${label}$`) }).locator("input").click();
  }
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
};
try {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  const material = form.getByPlaceholder("Search Quantainium");
  await material.click();
  await material.fill("Quantainium");
  await page.locator(".material-selector-option", { hasText: "Quantainium" }).first().click();
  await form.getByTestId("lot-quantity").first().fill("12.5");
  await form.getByTestId("lot-quality").first().fill("710");
  const location = form.getByPlaceholder("Lyria");
  await location.click();
  await location.fill("Lyria");
  await page.locator(".material-selector-option", { hasText: "Lyria" }).first().click();
  await form.getByPlaceholder("Friday night run").fill("e2e-mining");
  await form
    .getByPlaceholder("Ship, rock details")
    .fill("Automated mining check");
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.getByRole("tab", { name: "View entry list" }).click();
  if (!page.url().endsWith("#entry-list")) {
    throw new Error(`Hash not synced after tab click: ${page.url()}`);
  }
  await page
    .locator("#entry-list")
    .getByRole("heading", { name: "Quantainium" })
    .first()
    .waitFor({ timeout: 15000 });
  const body = await page.locator("body").innerText();
  if (!body.includes("Quantainium") || !body.includes("710")) {
    throw new Error("Mining entry did not appear after save");
  }
  await page.getByRole("heading", { name: "Material stock", level: 2 }).waitFor({ state: "visible" });
  if (await page.getByTestId("stock-lists").getByText("Quantainium (Raw)").count()) {
    throw new Error("Raw materials must not appear in the summary lists");
  }
  await page.goto(`${base}/#storage`, { waitUntil: "networkidle" });
  await page.locator("#stock-heading").waitFor({ state: "visible" });
  if (await page.locator("#add-entry").isVisible()) {
    throw new Error("Only the Storage section should show for /#storage");
  }

  await page.getByTestId("stock-lists").waitFor({ state: "visible" });
  const rows = page.locator("#storage .storage-row");
  const rowTexts = await rows.allInnerTexts();
  if (!rowTexts.some((text) => /Quantainium/.test(text) && /legendary/i.test(text))) {
    throw new Error(`Storage list missing Quantainium row: ${rowTexts.join(" | ")}`);
  }
  const rank = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1, unknown: 0 };
  const listNames = async () =>
    (await page.locator("#storage .storage-row .storage-link").allInnerTexts()).map((t) => t.trim());
  const defaultNames = await listNames();
  const alpha = [...defaultNames].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  if (defaultNames.join("|") !== alpha.join("|")) {
    throw new Error(`Default sort should match the dock (name A to Z): ${defaultNames.join(",")}`);
  }

  // The list and the dock use the same Name / Rarity controls, each with its own state.
  const dockSort = page.getByRole("group", { name: "Sort dock", exact: true });
  const listSort = page.getByRole("group", { name: "Sort storage list", exact: true });
  const pressed = async (group, label) =>
    (await group.getByRole("button", { name: label, exact: true }).getAttribute("aria-pressed")) === "true";
  if (await page.getByTestId("storage-sort").count()) throw new Error("The list should not have its own sort dropdown");
  if (!(await pressed(dockSort, "Name")) || !(await pressed(listSort, "Name"))) {
    throw new Error("Dock and list should both start on Name");
  }
  await dockSort.getByRole("button", { name: "Rarity", exact: true }).click();
  if (!(await pressed(dockSort, "Rarity")) || !(await pressed(listSort, "Name"))) {
    throw new Error("Choosing Rarity in the dock must not change the list sort");
  }
  const namesAfterDock = await listNames();
  if (namesAfterDock.join("|") !== defaultNames.join("|")) throw new Error("The dock sort must not reorder the storage list");
  await dockSort.getByRole("button", { name: "Name", exact: true }).click();
  await listSort.getByRole("button", { name: "Rarity", exact: true }).click();
  if (!(await pressed(listSort, "Rarity")) || !(await pressed(dockSort, "Name"))) {
    throw new Error("Choosing Rarity in the list must not change the dock sort");
  }
  await listSort.getByTestId("storage-sort-dir").click();
  const chipRanks = async () =>
    (await page.locator("#storage .storage-row .rarity-chip").allInnerTexts()).map((t) => rank[t.trim().toLowerCase()]);
  const byRarityDesc = await chipRanks();
  if (byRarityDesc.some((value, i) => i > 0 && value > byRarityDesc[i - 1] && byRarityDesc[i - 1] !== 0 && value !== 0)) {
    throw new Error(`Rarity, legendary first, expected: ${byRarityDesc}`);
  }
  if (byRarityDesc[0] !== 5) throw new Error(`Legendary should come first: ${byRarityDesc}`);
  await listSort.getByTestId("storage-sort-dir").click();
  if ((await page.getByTestId("stock-sort-dir").getAttribute("title")) !== "A to Z") {
    throw new Error("Reversing the list must not reverse the dock");
  }
  const byRarityAsc = (await chipRanks()).filter((value) => value !== 0);
  if (byRarityAsc.some((value, i) => i > 0 && value < byRarityAsc[i - 1])) {
    throw new Error(`Rarity, common first, expected: ${byRarityAsc}`);
  }
  await listSort.getByRole("button", { name: "Name", exact: true }).click();
  if (!(await pressed(dockSort, "Name"))) throw new Error("Choosing Name in the list must leave the dock alone");
  await dockSort.getByRole("button", { name: "Rarity", exact: true }).click();
  await page.getByTestId("stock-sort-dir").click();
  if (!(await pressed(listSort, "Name")) || (await listNames()).join("|") !== defaultNames.join("|")) {
    throw new Error("The list should keep Name A to Z while the dock sorts by rarity");
  }
  await dockSort.getByRole("button", { name: "Name", exact: true }).click();
  await listSort.getByRole("button", { name: "Rarity", exact: true }).click();
  if ((await page.getByTestId("storage-sort-dir").getAttribute("title")) !== "Legendary first") {
    await page.getByTestId("storage-sort-dir").click();
  }

  await page.getByTestId("storage-filter-rarity").click();
  for (const name of ["common", "uncommon", "rare", "epic", "legendary"]) {
    if ((await page.getByTestId(`storage-filter-rarity-${name}`).getAttribute("aria-pressed")) !== "true") {
      throw new Error(`All should show every rarity highlighted (${name})`);
    }
  }
  const tagWidths = await page.locator(".rarity-filter-tag").evaluateAll((tags) => [...new Set(tags.map((tag) => Math.round(tag.getBoundingClientRect().width * 10) / 10))]);
  if (tagWidths.length !== 1) throw new Error(`Rarity chips in the dropdown should share one width: ${tagWidths}`);
  await page.keyboard.press("Escape");
  const stateAll = page.getByTestId("storage-filter-state-all");
  const stateRaw = page.getByTestId("storage-filter-state-raw");
  const stateRefined = page.getByTestId("storage-filter-state-refined");
  if ((await stateAll.getAttribute("aria-pressed")) !== "true") {
    throw new Error("State chips should start on All");
  }
  if ((await stateRaw.getAttribute("aria-pressed")) === "true" || (await stateRefined.getAttribute("aria-pressed")) === "true") {
    throw new Error("Unrefined/Refined chips should be inactive while All is selected");
  }
  await dragRarity(page, "legendary", "epic");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Common to Epic") {
    throw new Error("Dragging from Legendary while All is selected should move only the bottom end");
  }
  await page.getByTestId("storage-filter-rarity-all").click();
  await dragRarity(page, "common", "rare");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Rare to Legendary") {
    throw new Error("Dragging across the rarity tags should select that range: " + await page.getByTestId("storage-filter-rarity-value").innerText());
  }
  const rareChips = await page.locator("#storage .rarity-chip").allInnerTexts();
  if (rareChips.length < 3 || new Set(rareChips.map((t) => t.toLowerCase())).size < 2) {
    throw new Error(`Rarity multi-select should show several rarities: ${rareChips}`);
  }
  for (const text of rareChips) {
    if (!/rare|epic|legendary/i.test(text)) {
      throw new Error(`Rarity filter let ${text} through`);
    }
  }
  await stateRefined.click();
  if ((await stateRefined.getAttribute("aria-pressed")) !== "true" || (await stateAll.getAttribute("aria-pressed")) === "true") {
    throw new Error("Refined chip should become active and clear All");
  }
  if ((await page.locator("#storage .storage-table thead th").allInnerTexts()).some((t) => /unrefined/i.test(t))) {
    throw new Error("Refined-only state filter should hide the Unrefined column");
  }
  await stateAll.click();
  if ((await stateAll.getAttribute("aria-pressed")) !== "true") {
    throw new Error("All chip should restore the unfiltered state");
  }
  await page.getByTestId("storage-filter-rarity").click();
  await page.getByTestId("storage-filter-rarity-all").click();
  await dragRarity(page, "legendary", "epic");
  await dragRarity(page, "common", "rare");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Rare to Epic") {
    throw new Error("Dragging each end in turn should select the range");
  }
  const midChips = await page.locator("#storage .rarity-chip").allInnerTexts();
  if (midChips.length < 1 || midChips.some((t) => !/rare|epic/i.test(t))) {
    throw new Error(`Rare to Epic should hide other rarities: ${midChips}`);
  }
  await page.getByTestId("storage-filter-rarity-all").click();
  await dragRarity(page, "common", "rare");
  await dragRarity(page, "legendary", "uncommon");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Uncommon to Rare") {
    throw new Error("Dragging an end of the range should resize it");
  }
  await dragRarity(page, "legendary", "epic");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Uncommon to Epic") {
    throw new Error("Dragging from nearer the high end should move the high end only");
  }
  const filterBoxes = await page.locator(".storage-toolbar .category-dd").evaluateAll((items) =>
    items.map((item) => ({
      width: Math.round(item.getBoundingClientRect().width),
      left: Math.round(item.getBoundingClientRect().left),
      valueX: Math.round(item.querySelector(".multi-dd-value, .category-combo-input").getBoundingClientRect().left - item.getBoundingClientRect().left),
      clipped: [...item.querySelectorAll(".multi-dd-value")].some((value) => value.scrollWidth > value.clientWidth),
    })),
  );
  if (filterBoxes.length < 2 || new Set(filterBoxes.map((box) => box.width)).size !== 1 || filterBoxes.some((box) => box.clipped)) {
    throw new Error(`Dropdown filters should share one fixed width and fit their text: ${JSON.stringify(filterBoxes)}`);
  }
  if (new Set(filterBoxes.map((box) => box.valueX)).size !== 1) {
    throw new Error(`Every filter title should take the same space before its value: ${JSON.stringify(filterBoxes)}`);
  }
  const gaps = filterBoxes.slice(1).map((box, index) => box.left - (filterBoxes[index].left + filterBoxes[index].width));
  if (new Set(gaps).size !== 1) throw new Error(`Filters should be evenly spaced: ${gaps}`);
  await dragRarity(page, "common", "rare");
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Rare to Epic") {
    throw new Error("Dragging from nearer the low end should move the low end only");
  }
  await page.getByTestId("storage-filter-rarity-epic").click();
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "Epic") {
    throw new Error("Clicking a tag should select only that rarity");
  }
  const epicOnly = await page.locator("#storage .rarity-chip").allInnerTexts();
  if (epicOnly.length < 1 || epicOnly.some((t) => !/epic/i.test(t))) {
    throw new Error(`Epic only should show epic rows: ${epicOnly}`);
  }
  await page.getByTestId("storage-filter-rarity-epic").click();
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "All") {
    throw new Error("Clicking the only selected tag again should clear the filter");
  }
  await page.getByTestId("storage-filter-rarity-legendary").click();
  await page.getByTestId("storage-filter-rarity-all").click();
  if ((await page.getByTestId("storage-filter-rarity-value").innerText()) !== "All") {
    throw new Error("All should clear the rarity range");
  }
  await page.keyboard.press("Escape");
  await page.getByTestId("storage-group-name").click();
  const headers = (await page.getByTestId("storage-table").locator("thead th").allInnerTexts()).map((h) => h.replace(/[\s▲▼]+/g, "").toLowerCase());
  const at = (label) => headers.findIndex((h) => h.toLowerCase().startsWith(label));
  if (at("rarity") >= 0 || at("material") !== 0 || at("unrefined") + 1 !== at("refined")) {
    throw new Error(`Rarity belongs left of the name, not its own column: ${headers}`);
  }
  const chipFirst = await page.locator("#storage .storage-row").first().evaluate((row) => {
    const chip = row.querySelector(".rarity-chip");
    const link = row.querySelector(".storage-link");
    return !!chip && !!link && !!(chip.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING) && chip.closest("td") === link.closest("td");
  });
  if (!chipFirst) throw new Error("The rarity chip should sit left of the material name, in the same cell");
  const spread = await page.getByTestId("storage-table").evaluate((table) => {
    const wrap = table.parentElement.getBoundingClientRect().width;
    const widths = [...table.querySelectorAll("thead th")].map((th) => Math.round(th.getBoundingClientRect().width));
    return { fill: table.getBoundingClientRect().width / wrap, rest: [...new Set(widths.slice(1).map((w) => Math.round(w / 2)))] };
  });
  if (spread.fill < 0.98 || spread.rest.length > 2) {
    throw new Error(`Storage table should span the page with its other columns evenly spaced: ${JSON.stringify(spread)}`);
  }
  const counts = await page.evaluate(() => ({
    total: document.querySelector("[data-testid=storage-count]")?.textContent,
    raw: document.querySelector("[data-testid=storage-count-raw]")?.textContent,
    refined: document.querySelector("[data-testid=storage-count-refined]")?.textContent,
    rows: document.querySelectorAll("#storage .storage-row").length,
  }));
  if (Number(counts.total) !== counts.rows || !(Number(counts.raw) >= 0) || !(Number(counts.refined) >= 0)) {
    throw new Error(`The material, unrefined and refined counts belong in the table header: ${JSON.stringify(counts)}`);
  }
  const rowUnits = await page.locator("#storage .storage-row td.num").allInnerTexts();
  if (rowUnits.some((text) => text.trim() !== "–" && !/\d\s*SCU$/.test(text.trim()))) {
    throw new Error(`Quantities should carry the SCU unit: ${rowUnits}`);
  }
  const headerText = (await page.locator("#storage .storage-table thead th").allInnerTexts()).join("|");
  if (!/unrefined/i.test(headerText) || !/highest quality/i.test(headerText)) throw new Error(`Headers should be written in full: ${headerText}`);
  const layout = await chipLayout(page);
  if (layout.count < 3 || layout.widths.length !== 1 || layout.maxOff > 1.5 || layout.clipped || layout.cols.length !== 1) {
    throw new Error(`Rarity chips should share one width with centered text, and quantity columns one width: ${JSON.stringify(layout)}`);
  }
  const chipHeight = await page.locator("#storage .storage-row .rarity-chip").first().evaluate((chip) => chip.getBoundingClientRect().height);
  if (chipHeight > 18) throw new Error(`Rarity chip should be small, got ${chipHeight}px high`);
  if (at("highestquality") < 0 || at("avg") >= 0 || at("quantity") >= 0) {
    throw new Error(`Storage should show Highest quality, not Avg quality or one Quantity: ${headers}`);
  }
  await page.getByTestId("stock-search").fill("legendary");
  const legendaryRows = await page.locator("#storage .storage-row .rarity-chip").allInnerTexts();
  if (legendaryRows.length < 1 || legendaryRows.some((text) => !/legendary/i.test(text))) {
    throw new Error(`Searching a rarity should filter by it: ${legendaryRows}`);
  }
  await page.getByTestId("stock-search").fill("epic++");
  const epicPlus = await page.locator("#storage .storage-row .rarity-chip").allInnerTexts();
  if (epicPlus.length < 1 || epicPlus.some((text) => !/epic|legendary/i.test(text))) {
    throw new Error(`epic++ should show epic and legendary only: ${epicPlus}`);
  }
  await page.getByTestId("stock-search").fill("gems");
  const gemRows = await page.locator("#storage .storage-row").evaluateAll((items) => items.map((item) => !!item.querySelector(".stock-gem")));
  if (gemRows.some((mark) => !mark)) throw new Error("gems should show only gem rows");
  await page.getByTestId("stock-search").fill("ore");
  const oreRows = await page.locator("#storage .storage-row").evaluateAll((items) => items.map((item) => !!item.querySelector(".stock-gem")));
  if (oreRows.some((mark) => mark)) throw new Error("ore should hide gem rows");
  await page.getByTestId("stock-search").fill(">850");
  const highValues = await page.locator("#storage .storage-row .band-badge-value").allInnerTexts();
  if (highValues.length < 1 || highValues.some((text) => Number(text) <= 850)) {
    throw new Error(`>850 should show highest quality above 850 only: ${highValues}`);
  }
  await page.getByTestId("stock-search").fill("quantainium");
  if ((await rows.count()) < 1 || (await rows.count()) > 3) {
    throw new Error("Search should narrow the list to Quantainium");
  }
  if ((await page.locator("#storage input[type=search]").count()) !== 0) {
    throw new Error("Storage should not have its own search; the dock search drives it");
  }
  const searchInput = page.getByTestId("stock-search");
  if (!/storage/i.test((await searchInput.getAttribute("placeholder")) ?? "")) {
    throw new Error("Dock search placeholder should describe storage on the storage page");
  }
  await page.evaluate(() => { window.location.hash = "#entry-list"; });
  await page.locator("#entry-list").waitFor({ state: "visible" });
  if (!/entries/i.test((await searchInput.getAttribute("placeholder")) ?? "")) {
    throw new Error("Dock search placeholder should describe entries on the entry list");
  }
  if ((await searchInput.inputValue()) !== "quantainium") {
    throw new Error("The search text should carry over between pages");
  }
  const entryRows = page.locator("#entry-list .entry-row");
  const quantEntries = await entryRows.count();
  for (const title of await entryRows.locator(".entry-material-name").allInnerTexts()) {
    if (!/quantainium/i.test(title)) throw new Error(`Entry list should follow the dock search: ${title}`);
  }
  await searchInput.fill("zzzz-nothing");
  if ((await entryRows.count()) !== 0) throw new Error("Entry list should be filtered by the dock search");
  await searchInput.fill("quantainium");
  if ((await entryRows.count()) !== quantEntries) throw new Error("Entry list should restore with the search");
  await page.evaluate(() => { window.location.hash = "#add-entry"; });
  await page.locator("#add-entry").waitFor({ state: "visible" });
  if (!/materials/i.test((await searchInput.getAttribute("placeholder")) ?? "")) {
    throw new Error("Dock search placeholder should describe materials on the add entry page");
  }
  await page.evaluate(() => { window.location.hash = "#storage"; });
  await page.locator("#storage").waitFor({ state: "visible" });
  if (await page.getByTestId("storage-table").locator("thead .sort-btn").count()) {
    throw new Error("Column headers should not sort; the dock controls do");
  }

  await page.getByTestId("stock-search").fill("");
  const zebra = async (theme) => {
    await page.mouse.move(0, 0);
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    return page.evaluate(() => {
      const paint = (css) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        return [ctx, css];
      };
      const resolve = (element) => {
        const [ctx] = paint("");
        const chain = [];
        for (let node = element; node; node = node.parentElement) chain.unshift(getComputedStyle(node).backgroundColor);
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, 1, 1);
        for (const bg of chain) {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
      };
      const color = (css) => {
        const [ctx] = paint("");
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
      };
      const lum = ([r, g, b]) => {
        const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      const rows = [...document.querySelectorAll("#storage .storage-row")];
      const odd = rows[0];
      const even = rows[1];
      const oddBg = resolve(odd);
      const evenBg = resolve(even);
      const text = (row) => color(getComputedStyle(row.querySelector(".storage-link")).color);
      return {
        rows: rows.length,
        stripe: ratio(oddBg, evenBg),
        textOdd: ratio(text(odd), oddBg),
        textEven: ratio(text(even), evenBg),
      };
    });
  };
  for (const theme of ["dark", "light"]) {
    const result = await zebra(theme);
    if (result.rows < 4) throw new Error("Need several rows to check zebra striping");
    if (result.stripe < 1.06) throw new Error(`Zebra rows should be easy to tell apart in ${theme}: ${JSON.stringify(result)}`);
    if (result.textOdd < 4.5 || result.textEven < 4.5) throw new Error(`Row text needs 4.5:1 contrast in ${theme}: ${JSON.stringify(result)}`);
  }
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    chipFirst: [...document.querySelectorAll("#storage .storage-row")].every((row) => {
      const chip = row.querySelector(".rarity-chip");
      const link = row.querySelector(".storage-link");
      const chipBox = chip.getBoundingClientRect();
      const linkBox = link.getBoundingClientRect();
      return chip.closest("td") === link.closest("td") && (chipBox.right <= linkBox.left + 1 || chipBox.bottom <= linkBox.top + 1);
    }),
  }));
  if (phone.overflow) throw new Error("Storage list should not overflow at 390px");
  if (!phone.chipFirst) throw new Error("The rarity chip should stay left of / above the name at 390px");
  const phoneLayout = await chipLayout(page);
  if (phoneLayout.widths.length !== 1 || phoneLayout.maxOff > 1.5 || phoneLayout.clipped || phoneLayout.cols.length !== 1) {
    throw new Error(`Rarity chips and quantity columns should stay uniform at 390px: ${JSON.stringify(phoneLayout)}`);
  }
  const sameRow = () => page.evaluate(() => {
    const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const filters = [
      ...document.querySelectorAll(
        "#storage .storage-toolbar .category-dd, #storage .storage-toolbar .storage-state-chips",
      ),
    ];
    const group = document.querySelector("[data-testid=storage-group]");
    const sort = document.querySelector("[data-testid=storage-sort-dock]");
    return {
      filtersOneRow: filters.length >= 3 && filters.every((f) => Math.abs(mid(f) - mid(filters[0])) < 3),
      groupSortOneRow: Math.abs(mid(group) - mid(sort)) < 3,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  for (const width of [390, 360, 900]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(300);
    const row = await sameRow();
    if (!row.filtersOneRow || !row.groupSortOneRow || row.overflow) {
      throw new Error(`Filters and Group by / Sort by should each stay on one line at ${width}px: ${JSON.stringify(row)}`);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.waitForTimeout(600);
  const groupBox = await page.getByTestId("storage-group").boundingBox();
  const sortBox = await page.getByTestId("storage-sort-dock").boundingBox();
  if (!groupBox || !sortBox || sortBox.x < groupBox.x + groupBox.width || Math.abs(sortBox.y + sortBox.height / 2 - (groupBox.y + groupBox.height / 2)) > 14) {
    throw new Error(`Sort should sit on the right, in line with Group by: ${JSON.stringify({ groupBox, sortBox })}`);
  }
  if (await page.getByText(/materials? in storage$/).count()) throw new Error("The material count belongs in the table header, not above the table");

  await page.getByTestId("storage-group-none").click();
  const lineHeaders = (await page.getByTestId("storage-table").locator("thead th").allInnerTexts()).map((h) => h.replace(/[\s\d]+$/, "").trim().toLowerCase());
  if (lineHeaders.join("|") !== "material|quality|quantity") {
    throw new Error(`Ungroup should list every quality on its own line with Quantity as the last column: ${lineHeaders}`);
  }
  const lineInfo = await page.locator("#storage .storage-row").evaluateAll((items) =>
    items.map((item) => ({
      name: item.querySelector(".storage-link").textContent.trim(),
      raw: !!item.querySelector(".form-badge-raw"),
      raw_text: item.querySelector(".form-badge-raw")?.textContent.trim() ?? "",
      qty: item.querySelectorAll(".storage-unit").length,
      quality: item.querySelector(".band-badge-value")?.textContent ?? null,
    })),
  );
  const qualitiesOf = (name) => lineInfo.filter((line) => line.name === name).map((line) => line.quality);
  if (new Set(qualitiesOf("Iron")).size < 2) throw new Error(`Iron should have a line per quality: ${JSON.stringify(lineInfo)}`);
  if (lineInfo.some((line) => line.qty !== 1)) throw new Error("Each ungrouped line should have a single quantity");
  const rightEdge = await page.locator("#storage .storage-row").first().evaluate((row) => {
    const table = row.closest("table").getBoundingClientRect();
    const cells = [...row.querySelectorAll("td")].map((td) => td.getBoundingClientRect());
    return table.right - cells[cells.length - 1].right;
  });
  if (rightEdge > 24) throw new Error(`Quantity should sit at the right edge in the ungrouped list: ${rightEdge}px away`);
  if (!lineInfo.some((line) => line.name === "Gold" && line.raw && line.raw_text === "Raw") || lineInfo.some((line) => line.name === "Agricium" && line.raw)) {
    throw new Error(`Unrefined stock should be tagged Raw, refined should not: ${JSON.stringify(lineInfo)}`);
  }
  const mergedIron = await page.locator("#storage .storage-row:not([data-continued])").evaluateAll((items) => items.filter((item) => item.querySelector(".storage-link").textContent.trim() === "Iron").length);
  if (mergedIron !== 1) throw new Error("Only the first line of a material should be a fresh row");
  const groupLabels = () => page.getByTestId("storage-group-label").allInnerTexts();
  if (await page.getByTestId("storage-group-label").count()) throw new Error("Ungroup should show no group headings");
  await page.getByTestId("storage-group-rarity").click();
  const rarityGroups = (await groupLabels()).map((t) => t.replace(/\s*\d+\s*$/, "").toLowerCase());
  if (rarityGroups.join("|") !== "common|uncommon|rare|epic|legendary".split("|").filter((r) => rarityGroups.includes(r)).join("|") && rarityGroups.join("|") !== "legendary|epic|rare|uncommon|common".split("|").filter((r) => rarityGroups.includes(r)).join("|")) {
    throw new Error(`Rarity groups should follow rarity order: ${rarityGroups}`);
  }
  await page.getByTestId("storage-group-state").click();
  const stateGroups = (await groupLabels()).map((t) => t.replace(/\s*\d+\s*$/, "").toLowerCase());
  if (!stateGroups.includes("unrefined") || !stateGroups.includes("refined")) throw new Error(`State groups: ${stateGroups}`);
  const stateToggle = page.getByTestId("storage-group-toggle").first();
  const stateBody = page.locator("#storage tbody[data-group]").first();
  const stateRowsBefore = await stateBody.locator(".storage-row").count();
  if (stateRowsBefore === 0) throw new Error("Groups should start expanded");
  await stateToggle.click();
  if ((await stateBody.locator(".storage-row").count()) !== 0 || (await stateToggle.getAttribute("aria-expanded")) !== "false") {
    throw new Error("Clicking a group heading should collapse it");
  }
  if (!(await stateBody.locator(".storage-group-row").count())) throw new Error("A collapsed group keeps its heading");
  await stateToggle.click();
  if ((await stateBody.locator(".storage-row").count()) !== stateRowsBefore) throw new Error("Clicking again should expand the group");
  await page.getByTestId("storage-group-location").click();
  const placeGroups = (await groupLabels()).map((t) => t.replace(/\s*\d+\s*$/, "").toLowerCase());
  if (!placeGroups.includes("daymar") || !placeGroups.includes("no location")) throw new Error(`Location groups: ${placeGroups}`);
  const daymarGroup = await page.locator("#storage tbody[data-group=Daymar] .storage-link").allInnerTexts();
  if (!daymarGroup.includes("Agricium") || daymarGroup.includes("Quantainium")) throw new Error(`Daymar group: ${daymarGroup}`);
  await page.getByTestId("storage-group-name").click();
  if (await page.getByTestId("storage-group-label").count()) throw new Error("Name grouping should not show letter headings");
  await page.getByTestId("storage-group-none").click();
  if (await page.getByTestId("storage-group-label").count()) throw new Error("Ungroup should remove group headings");

  const allCount = await rows.count();
  await pickFilter(page, "storage-filter-location", ["Daymar"]);
  const daymarNames = await page.locator("#storage .storage-row .storage-link").allInnerTexts();
  if (!daymarNames.includes("Agricium") || !daymarNames.includes("Copper") || daymarNames.includes("Quantainium") || daymarNames.length >= allCount) {
    throw new Error(`Location filter should keep only materials logged at Daymar: ${daymarNames}`);
  }
  if (Number(await page.getByTestId("storage-count").innerText()) !== new Set(daymarNames).size) {
    throw new Error("The Material header count should follow the filters");
  }
  await pickFilter(page, "storage-filter-location", ["Cellin"]);
  const twoPlaces = await page.locator("#storage .storage-row .storage-link").allInnerTexts();
  if (!twoPlaces.includes("Titanium") || !twoPlaces.includes("Agricium")) {
    throw new Error(`Location filter should accept several places: ${twoPlaces}`);
  }
  await page.getByTestId("storage-filter-location").click();
  await page.locator(".multi-dd[data-open] .category-option-all input").click();
  await page.keyboard.press("Escape");
  if ((await rows.count()) !== allCount) throw new Error("Clearing the location filter should restore the list");

  const loc = page.getByTestId("storage-filter-location");
  await loc.click();
  await loc.fill("day");
  const shown = await page.locator(".multi-dd[data-open] .category-option").allInnerTexts();
  if (shown.length < 1 || shown.some((text) => !/day/i.test(text))) {
    throw new Error(`Typing in Location should narrow the list: ${shown}`);
  }
  await loc.press("Enter");
  if ((await loc.getAttribute("data-summary")) !== "Daymar" || (await loc.inputValue()) !== "") {
    throw new Error("Enter should tick the first match and clear the typed text");
  }
  const typedRows = await listNames();
  if (!typedRows.includes("Agricium") || typedRows.includes("Quantainium")) {
    throw new Error(`Typed location should filter the list: ${typedRows}`);
  }
  await loc.fill("zzzz");
  if (!(await page.locator(".multi-dd[data-open] .category-empty").count())) throw new Error("Location should say when nothing matches");
  await page.keyboard.press("Escape");
  await loc.click();
  await page.locator(".multi-dd[data-open] .category-option-all input").click();
  await page.keyboard.press("Escape");
  if ((await rows.count()) !== allCount) throw new Error("Clearing the typed location filter should restore the list");

  const dockText = () => page.getByTestId("stock-lists").evaluate((el) => el.querySelector(".stock-grid")?.textContent ?? el.textContent ?? "");
  await page.getByTestId("stock-search").fill("daymar");
  const searchPlaces = await listNames();
  if (!searchPlaces.includes("Agricium") || !searchPlaces.includes("Copper") || searchPlaces.includes("Quantainium")) {
    throw new Error(`Dock search should also match locations: ${searchPlaces}`);
  }
  const dockPlaces = await dockText();
  if (!/Agric/.test(dockPlaces)) throw new Error("Dock search should match locations in the dock too");
  await page.getByTestId("stock-search").fill("refined");
  const refinedOnly = await listNames();
  if (!refinedOnly.includes("Agricium") || refinedOnly.includes("Gold")) {
    throw new Error(`Searching refined should skip unrefined-only stock: ${refinedOnly}`);
  }
  await page.getByTestId("stock-search").fill("unrefined");
  const rawOnly = await listNames();
  if (!rawOnly.includes("Gold") || rawOnly.includes("Copper")) {
    throw new Error(`Searching unrefined should show unrefined stock: ${rawOnly}`);
  }
  await page.getByTestId("stock-search").fill("");

  await rows.first().click();
  await page.getByTestId("storage-detail").waitFor();
  if (!/^#storage\/Quantainium/.test(new URL(page.url()).hash)) {
    throw new Error(`Detail hash not set: ${page.url()}`);
  }
  const detail = await page.getByTestId("storage-detail").innerText();
  if (!/In storage/.test(detail) || !/Used in crafts/.test(detail) || !/710/.test(detail)) {
    throw new Error(`Detail incomplete: ${detail}`);
  }
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("storage-detail").waitFor();

  const addLinks = page.getByTestId("storage-detail").getByRole("link", { name: "Add entry", exact: true });
  if ((await addLinks.count()) !== 1) throw new Error("Storage view should have a single Add entry button");
  await addLinks.click();
  await page.locator("#add-entry").waitFor({ state: "visible" });
  const prefilled = await page
    .locator("#add-entry [data-testid=run-material] .material-selector-control input")
    .first()
    .inputValue();
  if (!/Quantainium/.test(prefilled)) {
    throw new Error(`Add entry not prefilled: ${prefilled}`);
  }
  console.log(JSON.stringify({ ok: true, step: "mining-create" }));
} finally {
  await browser.close();
}
