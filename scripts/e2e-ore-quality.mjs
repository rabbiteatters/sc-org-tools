/**
 * Browser check for ore quality bands: live band in the log form, per-ore
 * band values, band badges in ledger/summaries/inventory, band filter.
 * Optional: SCREENSHOT=media/ore-quality-bands.png writes a screenshot.
 * Usage: BASE_URL=http://127.0.0.1:3200 node scripts/e2e-ore-quality.mjs
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3200";
const screenshot = process.env.SCREENSHOT;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
});

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function openTab(name) {
  await page.getByRole("tab", { name, exact: true }).click();
}

async function pickMaterial(name) {
  const form = page.locator("#add-entry form");
  const input = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  await input.click();
  await input.fill(name);
  const unrefined = /\((Ore|Raw)\)$/.test(name);
  const option = page
    .locator(".material-selector-option", { hasText: name.replace(/ \((Ore|Raw)\)$/, "") })
    .first();
  if (unrefined) await option.locator(".material-state-btn.form-badge-raw").click();
  else await option.click();
}

async function logHaul({ material, quantity, quality }) {
  const form = page.locator("#add-entry form");
  await openTab("Add entry");
  await pickMaterial(material);
  await form.getByTestId("lot-quantity").first().fill(String(quantity));
  await form.getByTestId("lot-quality").first().fill(String(quality));
  const live = await form.locator('[data-testid="live-band"]').innerText();
  await form.getByRole("button", { name: "Add entry" }).click();
  await openTab("View entry list");
  await page
    .locator("#entry-list .entry-row", { hasText: material.replace(/ \((Ore|Raw)\)$/, "") })
    .first()
    .waitFor({ timeout: 20_000 });
  return live;
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await openTab("Add entry");

  const form = page.locator("#add-entry form");
  await pickMaterial("Iron (Ore)");
  const bandValues = () =>
    form.locator(".lot-band-select option").evaluateAll((options) =>
      options.slice(1).map((option) => option.value),
    );
  const ironChips = await bandValues();
  assert(
    ironChips.join(",") === "325,521,664,710,874,907,970,1000",
    `Iron chips: ${ironChips}`,
  );
  await pickMaterial("Gold");
  const goldChips = await bandValues();
  assert(
    goldChips.join(",") === "264,553,644,786,864,916,959,1000",
    `Gold chips: ${goldChips}`,
  );
  await form.locator(".lot-band-select").first().selectOption({ index: 4 });
  assert(
    (await form.getByTestId("lot-quality").first().inputValue()) === "786",
    "Gold band 4 chip should set quality 786",
  );

  const ironLive = await logHaul({
    material: "Iron (Ore)",
    quantity: 12,
    quality: 710,
  });
  assert(/B4/.test(ironLive), `live band: ${ironLive}`);
  const goldLive = await logHaul({ material: "Gold", quantity: 5, quality: 786 });
  assert(/B4/.test(goldLive), `gold live band: ${goldLive}`);
  await logHaul({ material: "Gold", quantity: 3, quality: 1000 });

  await openTab("View entry list");
  const ledgerText = await page.locator("#entry-list").innerText();
  assert(/B4/.test(ledgerText) && /B8/.test(ledgerText), "ledger bands missing");

  await page.locator("#entry-list .band-filter-btn.band-tone-8").click();
  await page.waitForTimeout(400);
  const filtered = await page.locator("#entry-list .entry-row").count();
  assert(filtered >= 1, "band 8 filter returned nothing");
  const stillB4 = await page
    .locator("#entry-list .entry-row .band-badge.band-tone-4")
    .count();
  assert(stillB4 === 0, "band 8 filter still shows band 4 rows");
  await page.locator("#entry-list .band-filter-bar .form-filter-btn").first().click();

  await page.locator("#entry-list .band-group-toggle input").check();
  await page.waitForTimeout(400);
  assert(
    (await page.locator("#entry-list .band-group").count()) >= 2,
    "grouping by band should create sections",
  );
  await page.locator("#entry-list .band-group-toggle input").uncheck();

  await page.getByTestId("stock-lists").waitFor({ state: "visible" });
  await openTab("View storage");
  const invText = await page
    .locator('section[aria-labelledby="stock-heading"]')
    .innerText();
  assert(/B\d/.test(invText), "storage list should show quality band chips");
  await page.locator("#storage .storage-link").first().click();
  const detailText = await page.getByTestId("storage-detail").innerText();
  assert(/B\d/.test(detailText), "storage detail should show quality bands");

  if (screenshot) {
    await openTab("Add entry");
    await pickMaterial("Gold");
    await form.getByTestId("lot-quality").first().fill("786");
    const out = path.resolve(screenshot);
    await mkdir(path.dirname(out), { recursive: true });
    await page.locator("#add-entry").screenshot({ path: out });
    console.log(`wrote ${out}`);
  }
  console.log("e2e-ore-quality: ok");
} finally {
  await browser.close();
}
