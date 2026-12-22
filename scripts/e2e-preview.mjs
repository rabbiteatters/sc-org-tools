/**
 * Smoke test for the static preview (no DB, no server).
 *
 *   npm run build:preview && npm run preview        # terminal 1
 *   node scripts/e2e-preview.mjs                    # terminal 2
 *
 * BASE_URL defaults to the local preview server; point it at the live Pages
 * URL to test the deployed site. SCREENSHOT_PATH saves a mining-page capture.
 */
import { chromium } from "playwright";
import { appBase, siteBase } from "./app-base.mjs";
import { organizationsHtml } from "./rsi-fixtures.mjs";
const site = siteBase("http://127.0.0.1:4173/sc-org-tools");
const base = appBase("http://127.0.0.1:4173/sc-org-tools");


const origin = new URL(base).origin;
const screenshotPath = process.env.SCREENSHOT_PATH;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
});

const rsiOrgsHtml = organizationsHtml([
  { sid: "TESTORG", name: "Test Organization", rank: "Captain", main: true },
  { sid: "OTHERORG", name: "Other Org", rank: "Member" },
]);

// Static preview tries proxy → direct RSI → CORS relay; fulfill all with RSI-shaped HTML.
const fulfillRsiOrgs = async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: rsiOrgsHtml,
  });
};
await page.route("**/rsi-proxy/citizens/*/organizations", fulfillRsiOrgs);
await page.route("**/citizens/*/organizations", fulfillRsiOrgs);
await page.route("**/raw?url=*", fulfillRsiOrgs);

const offenders = [];
page.on("request", (request) => {
  const url = new URL(request.url());
  // Org fetch may hit RSI or a CORS relay from the static page; that is expected.
  if (
    url.hostname === "robertsspaceindustries.com" ||
    url.hostname.endsWith("allorigins.win")
  ) {
    return;
  }
  if (url.origin !== origin || url.pathname.includes("/api/")) {
    if (url.protocol.startsWith("http")) offenders.push(request.url());
  }
});
page.on("pageerror", (error) => offenders.push(`pageerror: ${error.message}`));

/** Profile Orgs use a custom listbox — open it before reading options. */
async function openOrgSelect(page) {
  const trigger = page.getByTestId("org-select");
  await trigger.waitFor();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
}

async function orgOption(page, sid) {
  await openOrgSelect(page);
  const option = page.getByTestId(`account-org-${sid}`);
  await option.waitFor();
  return option;
}

async function orgOptionText(page, sid) {
  return (await (await orgOption(page, sid)).innerText()) ?? "";
}

async function selectProfileOrg(page, sid) {
  await openOrgSelect(page);
  await page.getByTestId(`account-org-${sid}`).click();
}

function step(name) {
  console.log(JSON.stringify({ ok: true, step: name }));
}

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
const pickFilter = async (page, testId, labels) => {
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
  await page.goto(`${site}/`, { waitUntil: "networkidle" });
  await page.getByTestId("landing-page").waitFor();
  await page.getByRole("heading", { name: "SC Org Tools", level: 1 }).waitFor();
  await page.getByTestId("landing-preview-note").waitFor();

  // Without Discord, Try preview opens personal mode (no org required).
  await page.getByTestId("landing-enter-preview").click();
  await page.waitForURL(/\/home\/?$/);
  if (await page.getByTestId("preview-guest-org").count()) {
    throw new Error("Personal preview should not show a guest org badge");
  }
  step("guest-personal-to-home");

  // With Discord, verify is handle-only (no org field).
  await page.goto(`${site}/`, { waitUntil: "networkidle" });
  await page.getByTestId("landing-discord-login").click();
  if (await page.getByTestId("landing-org-input").count()) {
    throw new Error("Landing verify should only ask for RSI handle, not org SID");
  }
  await page.getByTestId("landing-handle-input").fill("Local_Pilot");
  await page.getByTestId("landing-get-code").click();
  const code = (await page.getByTestId("landing-verification-code").innerText()).trim();
  if (!/^SCORG-[A-Z0-9]{8}$/.test(code)) {
    throw new Error(`Expected local bio code, got ${code}`);
  }
  await page.getByTestId("landing-verify-handle").click();
  await page.getByTestId("landing-verified").waitFor();
  if (!/Local_Pilot/.test(await page.getByTestId("landing-display-name").innerText())) {
    throw new Error("Landing should display the RSI handle, not the Discord name");
  }
  // Static page should read orgs from the verified handle (not only guest SID).
  await page.getByTestId("landing-org-count").waitFor();
  if (!/2 orgs from RSI/i.test(await page.getByTestId("landing-org-count").innerText())) {
    throw new Error("Landing should show org count loaded from the verified handle");
  }
  await page.getByTestId("landing-enter-tools").click();
  await page.waitForURL(/\/home\/?$/);
  if (await page.getByTestId("preview-guest-org").count()) {
    throw new Error("Discord session should not show the guest org badge");
  }
  step("landing-to-home");

  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await page.getByText("data stays in your browser").first().waitFor();
  await page.getByRole("heading", { name: "Mining", level: 1 }).waitFor();
  await page.locator("#entry-list").locator(".entry-material-name", { hasText: "Quantainium" }).first().waitFor();
  const stockLists = page.getByTestId("stock-lists");
  const cells = stockLists.locator("li.stock-cell");
  const readCells = () =>
    cells.evaluateAll((items) =>
      items.map((item) => ({
        name: item.querySelector(".stock-name")?.getAttribute("aria-label") ?? "",
        label: item.querySelector(".stock-name-text")?.textContent ?? "",
        title: item.querySelector(".stock-name")?.getAttribute("title") ?? "",
        text: item.innerText,
      })),
    );
  const items = await readCells();
  const names = items.map((item) => item.name);
  const find = (name) => items.find((item) => item.name === name);
  const ouratite = find("Ouratite");
  const hadanite = find("Hadanite");
  if (!ouratite || !/910/.test(ouratite.text) || !/5\.33\s*SCU/.test(ouratite.text)) {
    throw new Error(`Refined summary row wrong: ${JSON.stringify(ouratite)}`);
  }
  if (!hadanite || !/860/.test(hadanite.text) || !/\b5\s*SCU/.test(hadanite.text)) {
    throw new Error(`Gem summary row wrong: ${JSON.stringify(hadanite)}`);
  }
  const aphorite = find("Aphorite");
  if (!aphorite || !/\b0\s*SCU/.test(aphorite.text)) {
    throw new Error(`Gems not in storage should be listed with 0 SCU: ${JSON.stringify(aphorite)}`);
  }
  if ((await stockLists.locator(".stock-cell-empty").count()) < 1) {
    throw new Error("Materials not in storage should be dimmed");
  }
  for (const item of items) {
    if ((item.label.length < 5 && item.label !== item.name) || item.label.length > 7 || !item.name.toLowerCase().startsWith(item.label.toLowerCase())) {
      throw new Error(`Name should be a short prefix: ${item.label} for ${item.name}`);
    }
    if (!item.title.startsWith(item.name)) {
      throw new Error(`Full name should be the hover hint: ${item.title}`);
    }
  }
  const labels = items
    .filter((item) => !/\(\s*pure\s*\)$/i.test(item.name))
    .map((item) => item.label.toLowerCase());
  if (new Set(labels).size !== labels.length) {
    throw new Error(`Short names must be unique: ${labels.join(", ")}`);
  }
  if (names.some((name) => /\(\s*(raw|ore)\s*\)/i.test(name))) {
    throw new Error(`Form variants must not be listed separately: ${names.join(", ")}`);
  }
  const lower = names.map((name) => name.toLowerCase());
  if (new Set(lower).size !== lower.length) {
    throw new Error(`Duplicate materials in summary: ${names.join(", ")}`);
  }
  const alpha = [...names].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" }));
  if (alpha.join("|") !== names.join("|")) {
    throw new Error(`Summary should be alphabetical by default: ${names.join(", ")}`);
  }
  if (!names.includes("Ouratite") || !names.includes("Hadanite")) {
    throw new Error("Refined and gems should be in one list");
  }
  const perRow = () =>
    cells.evaluateAll((nodes) => {
      const tops = new Map();
      for (const node of nodes) {
        const top = Math.round(node.getBoundingClientRect().top);
        tops.set(top, (tops.get(top) ?? 0) + 1);
      }
      return Math.max(...tops.values());
    });
  const originalViewport = page.viewportSize();
  for (const [width, expected] of [[1680, 10], [1280, 10], [800, 5], [430, 5], [390, 5], [360, 5]]) {
    await page.setViewportSize({ width, height: 900 });
    const count = await perRow();
    if (count < expected) throw new Error(`Expected at least ${expected} materials per row at ${width}px, got ${count}`);
  }
  if (originalViewport) await page.setViewportSize(originalViewport);
  const modeGroup = stockLists.getByTestId("stock-mode");
  const mode = (label) => modeGroup.getByRole("button", { name: label, exact: true });
  if ((await mode("Mixed").getAttribute("aria-pressed")) !== "true") {
    throw new Error("Mixed should be the default summary mode");
  }
  const mixedCount = items.length;
  await mode("Unrefined").click();
  const unrefinedItems = await readCells();
  const byName = (list, name) => list.find((item) => item.name === name);
  const quant = byName(unrefinedItems, "Quantainium");
  if (!quant || !/12\s*SCU/.test(quant.text) || /RAW/.test(quant.text)) {
    throw new Error(`Unrefined mode should show raw stock without tags: ${JSON.stringify(quant)}`);
  }
  const ouratiteRaw = byName(unrefinedItems, "Ouratite");
  if (ouratiteRaw && !/\b0\s*SCU/.test(ouratiteRaw.text)) {
    throw new Error(`Unrefined mode must not show refined stock: ${ouratiteRaw.text}`);
  }
  if (!byName(unrefinedItems, "Inert Materials") || unrefinedItems.length >= mixedCount) {
    throw new Error("Unrefined mode should list only materials that have an unrefined form");
  }
  await mode("Refined").click();
  const refinedItems = await readCells();
  const quantRefined = byName(refinedItems, "Quantainium");
  if (!quantRefined || !/\b0\s*SCU/.test(quantRefined.text) || refinedItems.some((item) => /RAW/.test(item.text))) {
    throw new Error(`Refined mode must ignore unrefined stock: ${JSON.stringify(quantRefined)}`);
  }
  if (byName(refinedItems, "Inert Materials") || !/5\.33\s*SCU/.test(byName(refinedItems, "Ouratite")?.text ?? "")) {
    throw new Error("Refined mode should list refined materials with their refined stock");
  }
  await mode("Mixed").click();
  if ((await readCells()).length !== mixedCount) throw new Error("Mixed mode should list every material");
  const viewport = stockLists.getByTestId("stock-viewport");
  const toggle = stockLists.getByTestId("stock-more");
  await page.setViewportSize({ width: 1280, height: 1100 });
  if ((await viewport.getAttribute("data-capped")) !== "false" || (await toggle.count()) !== 0) {
    throw new Error("A list that fits in a third of the page should not be capped");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await viewport.evaluate((el) => new Promise((resolve) => {
    const start = performance.now();
    const check = () => (el.getAttribute("data-capped") === "true" || performance.now() - start > 3000 ? resolve() : requestAnimationFrame(check));
    check();
  }));
  if ((await viewport.getAttribute("data-capped")) !== "true") {
    throw new Error("A list taller than a third of the page should be capped");
  }
  const cappedHeight = await viewport.evaluate((el) => el.getBoundingClientRect().height);
  const cellHeight = await cells.first().evaluate((el) => el.getBoundingClientRect().height);
  const cappedRows = Math.round(cappedHeight / (cellHeight + 8));
  if (cappedRows < 3 || cappedRows > 5 || cappedHeight > 844 / 3 + cellHeight) {
    throw new Error(`Capped list should show 3-5 rows within a third of the page, got ${cappedRows} rows, ${cappedHeight}px`);
  }
  if ((await toggle.getAttribute("aria-expanded")) !== "false") throw new Error("Dock should start collapsed");
  await toggle.click();
  if ((await viewport.getAttribute("data-capped")) !== "false" || (await viewport.evaluate((el) => el.getBoundingClientRect().height)) <= cappedHeight) {
    throw new Error("Show all should expand the full list");
  }
  await toggle.click();
  if ((await viewport.getAttribute("data-capped")) !== "true") {
    throw new Error("Show less should collapse the list again");
  }
  await page.setViewportSize(originalViewport ?? { width: 1280, height: 900 });
  const cellWidths = await cells.evaluateAll((nodes) => [...new Set(nodes.map((n) => Math.round(n.getBoundingClientRect().width)))]);
  if (cellWidths.length !== 1) {
    throw new Error(`Items should have a fixed width, got ${cellWidths.join(", ")}`);
  }
  for (const unrefinedName of ["Quantainium", "Gold"]) {
    const unrefined = find(unrefinedName);
    if (!unrefined || !/RAW/.test(unrefined.text) || !/Unrefined only/.test(unrefined.title)) {
      throw new Error(`${unrefinedName} should show its unrefined stock with a RAW hint: ${JSON.stringify(unrefined)}`);
    }
    if (/\b0\s*SCU/.test(unrefined.text)) {
      throw new Error(`${unrefinedName} should show unrefined stock instead of 0: ${unrefined.text}`);
    }
  }
  if (items.some((item) => /RAW/.test(item.text) && !/Unrefined only/.test(item.title))) {
    throw new Error("Every RAW tag needs the unrefined hint");
  }
  if (await stockLists.getByRole("button", { name: "Quality", exact: true }).count()) {
    throw new Error("Quality sort should be replaced by Rarity");
  }
  await stockLists.getByRole("button", { name: "Rarity", exact: true }).click();
  const rarityAsc = await readCells();
  if (!/Common/.test(rarityAsc[0].title)) {
    throw new Error(`Rarity ascending should start with Common: ${rarityAsc[0].title}`);
  }
  await stockLists.getByTestId("stock-sort-dir").click();
  const rarityDesc = await readCells();
  if (!/Legendary/.test(rarityDesc[0].title)) {
    throw new Error(`Rarity descending should start with Legendary: ${rarityDesc[0].title}`);
  }  await stockLists.getByRole("button", { name: "Name", exact: true }).click();
  const names2 = (await readCells()).map((item) => item.name);
  if (names2[0].localeCompare(names2[names2.length - 1], undefined, { sensitivity: "base" }) < 0) {
    throw new Error("Name descending should start with Z");
  }
  const search = stockLists.getByTestId("stock-search");
  await search.fill("ouRat");
  const found = await readCells();
  if (found.length !== 1 || !/Ouratite/i.test(found[0].title)) {
    throw new Error(`Search should narrow to Ouratite: ${JSON.stringify(found)}`);
  }
  await search.fill("zzzz-none");
  if ((await readCells()).length !== 0) throw new Error("Search with no match should list nothing");
  await search.fill("");
  if ((await readCells()).length < 20) throw new Error("Clearing search should restore the list");
  await search.press("Escape");
  const searchBox = await search.boundingBox();
  const listBox = await stockLists.getByTestId("stock-viewport").boundingBox();
  const modeBox = await modeGroup.boundingBox();
  if (!(searchBox.y < modeBox.y && modeBox.y < listBox.y)) {
    throw new Error("Dock order should be search, mode and sort controls, then the list");
  }  await page.getByRole("tab", { name: "View storage", exact: true }).click();
  await stockLists.waitFor({ state: "visible" });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  await stockLists.waitFor({ state: "visible" });
  await page.getByRole("tab", { name: "View entry list", exact: true }).click();
  step("summary-stock-lists");

  await page.getByRole("tab", { name: "View storage", exact: true }).click();
  await page.getByRole("group", { name: "Sort storage list", exact: true }).getByRole("button", { name: "Rarity", exact: true }).click();
  if ((await page.getByTestId("storage-sort-dir").getAttribute("title")) !== "Legendary first") {
    await page.getByTestId("storage-sort-dir").click();
  }
  const storageRows = page.locator("#storage .storage-row:not([data-continued])");
  await page.waitForFunction(() => document.querySelector("#storage .storage-row")?.textContent?.includes("Quantainium"), null, { timeout: 5000 }).catch(() => {});
  const firstRow = await storageRows.first().innerText();
  if (!/Quantainium/.test(firstRow) || !/legendary/i.test(firstRow) || !/12/.test(firstRow)) {
    throw new Error(`Storage should list Quantainium first (rarity desc): ${firstRow}`);
  }
  await dragRarity(page, "common", "rare");
  if ((await storageRows.count()) !== 5) {
    throw new Error(`Rare+ should show 5 demo materials, got ${await storageRows.count()}`);
  }
  await storageRows.first().click();
  const detail = page.getByTestId("storage-detail");
  await detail.waitFor();
  const detailText = await detail.innerText();
  if (!/Quantainium/.test(detailText) || !/Entries \(/i.test(detailText) || !/Used in crafts/.test(detailText)) {
    throw new Error(`Detail incomplete: ${detailText}`);
  }
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("storage-detail").waitFor();
  const addLinks = page.getByTestId("storage-detail").getByRole("link", { name: "Add entry", exact: true });
  if ((await addLinks.count()) !== 1) throw new Error("Storage view should have a single Add entry button");
  await addLinks.click();
  const prefilled = await page
    .locator("#add-entry [data-testid=run-material] .material-selector-control input")
    .first()
    .inputValue();
  if (!/Quantainium/.test(prefilled)) {
    throw new Error(`Add entry not prefilled: ${prefilled}`);
  }
  if (!/location=/.test(new URL(page.url()).hash)) {
    throw new Error(`Add entry should prefill the last location: ${page.url()}`);
  }
  await page.locator("#add-entry [data-testid=run-material] .material-selector-control input").first().click();
  const typeGroup = page.locator('#add-entry [role="group"][aria-label^="Material type"]').first();
  const typeLabels = await typeGroup.locator("button > span:first-child").allInnerTexts();
  if (typeLabels.join() !== "Ore,Gem") throw new Error(`Type should be Ore or Gem: ${typeLabels}`);
  await page.keyboard.press("Escape");
  step("storage-list-detail");
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  step("mining-seeded");

  const openTab = (name) =>
    page.getByRole("tab", { name, exact: true }).click();
  await openTab("Add entry");
  const form = page.locator("#add-entry form");
  await form.getByPlaceholder("Search Quantainium").fill("Preview Test Ore");
  await form.getByTestId("lot-quantity").first().fill("33");
  await form.getByTestId("lot-quality").first().fill("770");
  await form.getByRole("button", { name: "Add entry" }).click();
  await openTab("View entry list");
  await page
    .locator("#entry-list")
    .getByRole("heading", { name: "Preview Test Ore" })
    .first()
    .waitFor({ timeout: 10_000 });
  step("mining-add");

  await page.reload({ waitUntil: "networkidle" });
  await openTab("View entry list");
  await page
    .locator("#entry-list")
    .getByRole("heading", { name: "Preview Test Ore" })
    .first()
    .waitFor({ timeout: 10_000 });
  step("mining-persisted-in-localstorage");

  const lots = page.locator("#entry-list [data-testid=entry-lot]");
  const unrefined = page.locator("#entry-list [data-testid=entry-lot][data-form=raw]");
  const lotsBefore = await lots.count();
  const unrefinedBefore = await unrefined.count();
  if (unrefinedBefore < 1) throw new Error("Seed should contain unrefined lots");
  await page.getByTestId("unrefined-only").click();
  if ((await lots.count()) !== unrefinedBefore) {
    throw new Error("Unrefined only should show just the unrefined lots");
  }
  await page.getByTestId("unrefined-only").click();

  const dialog = page.getByTestId("refine-dialog");
  const firstUnrefined = page.locator("#entry-list [data-testid=entry-lot][data-form=raw]").first();
  const qtyText = await firstUnrefined.locator(".entry-lot-qty strong").innerText();
  await firstUnrefined.getByTestId("refine-lot").click();
  await dialog.waitFor();
  await dialog.locator("#refine-amount").fill(qtyText.trim());
  if ((await dialog.getByTestId("refine-method").locator("option").count()) !== 9) {
    throw new Error("The refine dialog should offer the nine refining methods");
  }
  await dialog.getByTestId("refine-method").selectOption("dinyx");
  await dialog.getByTestId("refine-refinery").selectOption("Levski");
  await dialog.getByTestId("refine-set-base").click();
  await dialog.getByText(/Org base location: Levski/).waitFor({ timeout: 10_000 });
  if (!/yield \d+(\.\d+)?%/.test(await dialog.getByTestId("refine-preview").innerText())) {
    throw new Error("The preview should show the yield");
  }
  const suggestedOut = Number(await dialog.getByTestId("refine-output-input").inputValue());
  await dialog.getByTestId("refine-output-input").fill(String(Math.round((suggestedOut / 2) * 100) / 100));
  await dialog.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/^Refined .* at Levski \(Dinyx Solventation\).*\(amount adjusted\)/).waitFor({ timeout: 10_000 });
  if ((await page.locator("#entry-list [data-testid=refine-meta]").count()) < 1) {
    throw new Error("The refined lot should show its refinery and method");
  }
  if ((await unrefined.count()) !== unrefinedBefore - 1) {
    throw new Error("Refining a whole lot should leave one fewer unrefined lot");
  }
  await page.getByTestId("refine-undo").click();
  await page.getByTestId("refine-notice").getByText(/Undid/).waitFor({ timeout: 10_000 });
  if ((await unrefined.count()) !== unrefinedBefore || (await lots.count()) !== lotsBefore) {
    throw new Error("Undo should restore the unrefined lot");
  }

  const partial = page.locator("#entry-list [data-testid=entry-lot][data-form=raw]").first();
  await partial.getByTestId("refine-lot").click();
  await dialog.waitFor();
  const baseDefault = await dialog.getByTestId("refine-refinery").locator("option").first().innerText();
  if (!/Default: (Levski|.+)/.test(baseDefault)) throw new Error(`Unexpected default: ${baseDefault}`);
  await dialog.getByTestId("refine-amount").fill("0.5");
  await dialog.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/Refined 0\.5 SCU/).waitFor({ timeout: 10_000 });
  if ((await lots.count()) !== lotsBefore + 1) {
    throw new Error("A partial refine should add a refined lot next to the unrefined one");
  }
  await page.reload({ waitUntil: "networkidle" });
  await openTab("View entry list");
  await lots.first().waitFor();
  if ((await lots.count()) !== lotsBefore + 1) {
    throw new Error("Partial refine should persist in localStorage");
  }
  const baseStored = await page.evaluate(() =>
    Object.keys(localStorage).map((key) => localStorage.getItem(key)).some((value) => value?.includes('"baseLocation":"Levski"')),
  );
  if (!baseStored) throw new Error("The org base location should persist in localStorage");
  step("mining-refine-undo");

  if (screenshotPath) {
    await page.screenshot({ path: screenshotPath, fullPage: false });
    step("screenshot");
  }

  await page.getByRole("link", { name: "Crafting", exact: true }).click();
  await page.getByRole("heading", { name: "Craft planner" }).waitFor();
  await page.waitForURL(/\/craft\/?$/);
  const combo = page.getByRole("combobox").first();
  await combo.waitFor();
  await combo.click();
  await page.waitForTimeout(300);
  await combo.fill("Org Starter");
  await page.getByRole("option", { name: /Org Starter Cargo Kit/ }).first().click();
  await page.locator('input[type="number"]').first().fill("1");
  const mark = page.getByRole("button", { name: "Mark crafted / complete" });
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Mark crafted"),
    );
    return btn && !btn.disabled;
  });
  await mark.click();
  await page
    .locator(".entry-list")
    .getByRole("heading", { name: "Org Starter Cargo Kit" })
    .first()
    .waitFor({ timeout: 10_000 });
  step("craft-complete-deducts");

  await page.getByRole("link", { name: "Reputation", exact: true }).click();
  await page.getByRole("heading", { name: "Reputation", level: 1 }).waitFor();
  const name = `Pilot-${Date.now().toString().slice(-5)}`;
  const roster = page.locator("#roster form");
  await roster.locator('input[name="name"]').fill(name);
  await roster.getByRole("button", { name: "Add crewmate" }).click();
  await page
    .locator("#roster")
    .getByRole("heading", { name })
    .waitFor({ timeout: 10_000 });
  step("rep-add-crewmate");

  const update = page.locator("#update-rep form");
  const crewSelect = update.locator("select").nth(0);
  const crewLabels = await crewSelect.locator("option").allTextContents();
  await crewSelect.selectOption({
    label: crewLabels.find((label) => label.includes(name)).trim(),
  });
  const factionSelect = update.locator("select").nth(1);
  const factionLabels = await factionSelect.locator("option").allTextContents();
  if (factionLabels.length < 20) {
    throw new Error(`Only ${factionLabels.length} factions loaded`);
  }
  await factionSelect.selectOption({
    label: factionLabels.find((label) => /ArcCorp/i.test(label)).trim(),
  });
  await update.locator('input[type="number"]').fill("6500");
  await update.getByRole("button", { name: /Save reputation|Update reputation/ }).click();
  await page
    .locator("#ledger")
    .getByRole("heading", { name })
    .first()
    .waitFor({ timeout: 10_000 });
  step("rep-add-standing");

  await page.getByRole("link", { name: "Catalog", exact: true }).click();
  await page.getByRole("heading", { name: "Catalog browser" }).waitFor();
  const firstMission = page.locator(".scmdb-list .scmdb-card").first();
  await firstMission.waitFor({ timeout: 30_000 });
  await firstMission.click();
  await page.getByRole("heading", { name: /Crew who can run this/i }).waitFor();
  step("catalog-browse");

  if (!/Local_Pilot/.test(await page.getByTestId("account-menu-name").innerText())) {
    throw new Error("Nav should show the RSI handle as the account name");
  }
  await page.getByTestId("account-menu").click();
  await page.getByTestId("account-menu-profile").click();
  await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor();
  await page.getByTestId("demo-account-note").waitFor();
  if (!/Local_Pilot/.test(await page.getByTestId("account-display-name").innerText())) {
    throw new Error("Account identity should be the RSI handle");
  }
  if ((await page.getByTestId("profile-picture").count()) !== 1) {
    throw new Error("Profile page should show the profile picture");
  }
  await page.getByTestId("profile-picture-cycle").click();
  await page.getByTestId("profile-picture-source").filter({ hasText: "Discord" }).waitFor();
  await page.getByTestId("profile-picture-cycle").click();
  await page.getByTestId("profile-picture-source").filter({ hasText: "RSI" }).waitFor();
  if (!/Local_Pilot/.test(await page.getByTestId("account-display-name").innerText())) {
    throw new Error("Account should show the landing login handle");
  }
  const profileTag = page.getByTestId("account-identity").getByTestId("account-verify-tag");
  const verifyTag = await profileTag.innerText();
  if (!/verified/i.test(verifyTag) || /unverified/i.test(verifyTag)) {
    throw new Error(`Account should show verified tag: ${verifyTag}`);
  }
  if (!(await profileTag.getAttribute("class"))?.includes("badge-verified")) {
    throw new Error("Profile verified tag should use badge-verified");
  }
  await page.getByTestId("profile-org-memberships").waitFor();
  if (!/Test Organization/.test(await page.getByTestId("profile-org-TESTORG").innerText())) {
    throw new Error("Profile org list should use names from the RSI organizations page");
  }
  const lastChecked = (await page.getByTestId("org-last-checked").innerText()).trim();
  if (lastChecked === "never") {
    throw new Error("Last checked must show a real timestamp when orgs are listed");
  }
  if (await page.getByTestId("set-default-org").count()) {
    throw new Error("Default organisation belongs on Profile Settings, not View");
  }
  await page.getByTestId("recheck-org").click();
  await page.getByText(/Confirmed: Local_Pilot/i).waitFor();
  if (await page.getByTestId("get-code").count()) {
    throw new Error("Verified account must not ask for a new bio code");
  }
  if (await page.getByTestId("unlink-handle").count()) {
    throw new Error("View mode must not show Unlink");
  }
  await page.getByTestId("profile-mode-edit").click();
  await page.getByTestId("unlink-handle").waitFor();
  if (await page.getByTestId("set-default-org").count()) {
    throw new Error("Default organisation belongs on Profile Settings, not Edit");
  }
  await page.getByTestId("profile-mode-view").click();
  if (await page.getByTestId("unlink-handle").count()) {
    throw new Error("Leaving Edit must hide Unlink");
  }
  if (await page.getByTestId("org-input").count()) {
    throw new Error("Handle verify must not require an organisation SID field");
  }
  await page.getByTestId("profile-open-settings").click();
  if ((await page.getByTestId("profile-open-settings").getAttribute("aria-pressed")) !== "true") {
    throw new Error("Profile Settings must mark the Settings tab selected");
  }
  await page.getByTestId("settings-default-org").waitFor();
  await page.getByTestId("profile-visibility-private").waitFor();
  await page.getByTestId("profile-visibility-public").click();
  await page.getByText(/Profile is public/).waitFor();
  await page.getByTestId("profile-field-picture").waitFor();
  if ((await page.getByTestId("profile-field-discord").getAttribute("aria-pressed")) !== "false") {
    throw new Error("Discord identity should start hidden from other viewers");
  }
  await page.getByTestId("account-org-list").waitFor();
  if ((await (await orgOption(page, "OTHERORG")).getAttribute("data-configured")) !== "false") {
    throw new Error("Orgs not set up for the app should be marked not set up");
  }
  await page.keyboard.press("Escape");
  await selectProfileOrg(page, "TESTORG");
  await page.getByTestId("set-default-org").click();
  await page.getByText(/Org view: TESTORG|TESTORG/i).waitFor();
  if (await page.getByTestId("settings-theme").count()) {
    throw new Error("Profile Settings must not include app theme controls");
  }
  if (await page.getByRole("link", { name: "Open hub" }).count()) {
    throw new Error("Open hub belongs on app Settings, not Profile Settings");
  }
  if (await page.getByRole("button", { name: "Initialize" }).count()) {
    throw new Error("Initialize belongs on app Settings, not Profile Settings");
  }
  await page.getByTestId("account-menu").click();
  await page.getByTestId("account-menu-settings").click();
  await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
  await page.getByTestId("settings-theme").waitFor();
  if (await page.getByTestId("set-default-org").count()) {
    throw new Error("App Settings must not own the default organisation");
  }
  if (await page.getByTestId("settings-default-org").count()) {
    throw new Error("App Settings must not show the character default organisation");
  }
  await page.getByTestId("settings-org-hub").waitFor();
  await page.getByRole("link", { name: "Open hub" }).waitFor();
  // Init belongs on `/org` manage when the preview org is already set up.
  if (await page.getByTestId("init-org").count()) {
    throw new Error("Settings preview must not show org Init (manage-only)");
  }
  step("account-demo");

  await page.getByRole("link", { name: "Mining", exact: true }).click();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await page
    .locator("#entry-list")
    .getByRole("heading", { name: "Preview Test Ore" })
    .waitFor({ state: "detached", timeout: 10_000 });
  step("reset-demo");

  if (offenders.length > 0) {
    throw new Error(`Unexpected network/errors:\n${offenders.join("\n")}`);
  }
  console.log(JSON.stringify({ ok: true, step: "no-server-requests" }));
} finally {
  await browser.close();
}
