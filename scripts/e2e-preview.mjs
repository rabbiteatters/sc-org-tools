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

const base = (
  process.env.BASE_URL ?? "http://127.0.0.1:4173/sc-org-tools"
).replace(/\/$/, "");
const origin = new URL(base).origin;
const screenshotPath = process.env.SCREENSHOT_PATH;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
});

const offenders = [];
page.on("request", (request) => {
  const url = new URL(request.url());
  if (url.origin !== origin || url.pathname.includes("/api/")) {
    if (url.protocol.startsWith("http")) offenders.push(request.url());
  }
});
page.on("pageerror", (error) => offenders.push(`pageerror: ${error.message}`));

function step(name) {
  console.log(JSON.stringify({ ok: true, step: name }));
}

try {
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await page.getByText("data stays in your browser").first().waitFor();
  await page.getByRole("heading", { name: "Mining", level: 1 }).waitFor();
  await page.locator("#entry-list").getByText("Quantainium (Raw)").first().waitFor();
  const stockLists = page.getByTestId("stock-lists");
  const cells = stockLists.locator("li.stock-cell");
  const rows = await cells.allInnerTexts();
  const names = await stockLists.locator(".stock-name-text").allInnerTexts();
  const ouratite = rows.find((text) => /Ouratite/.test(text));
  const hadanite = rows.find((text) => /Hadanite/.test(text));
  if (!ouratite || !/910/.test(ouratite) || !/5\.33/.test(ouratite)) {
    throw new Error(`Refined summary row wrong: ${rows.join(" | ")}`);
  }
  if (!hadanite || !/860/.test(hadanite) || !/\b5\b/.test(hadanite)) {
    throw new Error(`Gem summary row wrong: ${rows.join(" | ")}`);
  }
  if (!/5\.33\s*SCU/.test(ouratite) || !/\b5\s*SCU/.test(hadanite)) {
    throw new Error(`Quantities should be shown in SCU: ${ouratite} | ${hadanite}`);
  }
  const aphorite = rows.find((text) => /Aphorite/.test(text));
  if (!aphorite || !/\b0\b/.test(aphorite)) {
    throw new Error(`Gems not in storage should be listed with 0: ${rows.join(" | ")}`);
  }
  if ((await stockLists.locator(".stock-cell-empty").count()) < 1) {
    throw new Error("Materials not in storage should be dimmed");
  }
  if (names.some((name) => /\(\s*(raw|ore|pure)\s*\)/i.test(name))) {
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
  const columnCount = () =>
    page.locator(".stock-grid").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  const originalViewport = page.viewportSize();
  for (const [width, expected] of [[1680, 10], [1280, 10], [800, 5]]) {
    await page.setViewportSize({ width, height: 900 });
    const cols = await columnCount();
    if (cols < expected) throw new Error(`Expected ${expected} summary columns at ${width}px, got ${cols}`);
  }
  if (originalViewport) await page.setViewportSize(originalViewport);
  await stockLists.getByRole("button", { name: "Quality", exact: true }).click();
  const lowFirst = await cells.first().innerText();
  if (!/Aslarite/.test(lowFirst)) {
    throw new Error(`Quality ascending should start with the lowest quality: ${lowFirst}`);
  }
  await stockLists.getByTestId("stock-sort-dir").click();
  const highFirst = await cells.first().innerText();
  if (!/Ouratite/.test(highFirst)) {
    throw new Error(`Quality descending should start with the highest quality: ${highFirst}`);
  }
  const lastCell = await cells.last().innerText();
  if (!/\b0\b/.test(lastCell)) {
    throw new Error("Materials without quality should sort last");
  }
  await stockLists.getByRole("button", { name: "Name", exact: true }).click();
  const names2 = await stockLists.locator(".stock-name-text").allInnerTexts();
  if (names2[0].localeCompare(names2[names2.length - 1], undefined, { sensitivity: "base" }) < 0) {
    throw new Error("Name descending should start with Z");
  }  await page.getByRole("tab", { name: "View storage", exact: true }).click();
  await stockLists.waitFor({ state: "visible" });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  await stockLists.waitFor({ state: "visible" });
  await page.getByRole("tab", { name: "View entry list", exact: true }).click();
  step("summary-stock-lists");

  await page.getByRole("tab", { name: "View storage", exact: true }).click();
  const storageRows = page.locator("#storage .storage-row");
  const firstRow = await storageRows.first().innerText();
  if (!/Quantainium/.test(firstRow) || !/legendary/i.test(firstRow) || !/12/.test(firstRow)) {
    throw new Error(`Storage should list Quantainium first (rarity desc): ${firstRow}`);
  }
  await page.getByRole("button", { name: "Rare+", exact: true }).click();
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
  await page.getByRole("link", { name: "Add entry for this material" }).click();
  const prefilled = await page
    .locator('#add-entry input[type="hidden"][name="materialName"]')
    .inputValue();
  if (!/Quantainium/.test(prefilled)) {
    throw new Error(`Add entry not prefilled: ${prefilled}`);
  }
  step("storage-list-detail");
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  step("mining-seeded");

  const openTab = (name) =>
    page.getByRole("tab", { name, exact: true }).click();
  await openTab("Add entry");
  const form = page.locator("#add-entry form");
  await form.getByPlaceholder("Quantanium").fill("Preview Test Ore");
  await form.locator('input[name="quantity"]').fill("33");
  await form.locator('input[name="quality"]').fill("770");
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
