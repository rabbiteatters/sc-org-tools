import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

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
  const rarities = await page
    .locator("#storage .storage-row .rarity-badge")
    .allInnerTexts();
  const ranks = rarities.map((text) => rank[text.trim().toLowerCase()]);
  if (ranks.some((value, i) => i > 0 && value > ranks[i - 1])) {
    throw new Error(`Default sort should be rarity desc: ${rarities.join(",")}`);
  }

  await page.getByRole("button", { name: "Rare+", exact: true }).click();
  for (const text of await page.locator("#storage .rarity-badge").allInnerTexts()) {
    if (!/rare|epic|legendary/i.test(text)) {
      throw new Error(`Rare+ filter let ${text} through`);
    }
  }
  await page.getByRole("button", { name: "All", exact: true }).first().click();
  const headers = (await page.getByTestId("storage-table").locator("thead th").allInnerTexts()).map((h) => h.replace(/[\s▲▼]+/g, "").toLowerCase());
  const at = (label) => headers.findIndex((h) => h.toLowerCase().startsWith(label));
  if (at("rarity") < 0 || at("rarity") > at("unrefined") || at("unrefined") + 1 !== at("refined")) {
    throw new Error(`Rarity should come before the split Unrefined / Refined quantities: ${headers}`);
  }
  if (at("highestquality") < 0 || at("avg") >= 0 || at("quantity") >= 0) {
    throw new Error(`Storage should show Highest quality, not Avg quality or one Quantity: ${headers}`);
  }
  await page.getByTestId("stock-search").fill("legendary");
  const legendaryRows = await page.locator("#storage .storage-row .rarity-badge").allInnerTexts();
  if (legendaryRows.length < 1 || legendaryRows.some((text) => !/legendary/i.test(text))) {
    throw new Error(`Searching a rarity should filter by it: ${legendaryRows}`);
  }
  await page.getByTestId("stock-search").fill("epic++");
  const epicPlus = await page.locator("#storage .storage-row .rarity-badge").allInnerTexts();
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
  const nameHeader = page.getByTestId("storage-table").getByRole("columnheader", { name: /Material/ });
  await nameHeader.getByRole("button").click();
  if ((await nameHeader.getAttribute("aria-sort")) !== "ascending") {
    throw new Error("Clicking Material should sort by name ascending");
  }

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
