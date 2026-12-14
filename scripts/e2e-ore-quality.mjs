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
  const bandValues = async () => {
    const values = await form
      .locator(".quality-selector-bar .band-chip")
      .evaluateAll((chips) => chips.map((chip) => chip.getAttribute("data-value")));
    return values;
  };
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
  assert((await form.locator(".quality-selector-inline-bar").count()) === 1, "Wide rows show the band bar inline");
  assert((await form.locator(".quality-selector-menu").count()) === 0, "No dropdown when the bar is inline");
  const textbox = await form.getByTestId("lot-quality").first().boundingBox();
  assert(textbox != null && textbox.width <= 2, "No visible quality textbox when the bar is shown");
  assert((await form.locator(".quality-selector-caret").count()) === 0, "No caret when the bar is inline");
  await form.locator(".quality-selector-bar .band-chip[data-band='4']").first().click();
  assert(
    (await form.getByTestId("lot-quality").first().inputValue()) === "786",
    "Gold band 4 chip should set quality 786",
  );
  assert((await form.locator("select").count()) === 0, "Quality and band are one control, no separate band select");
  const qty = await form.getByTestId("lot-quantity").first().boundingBox();
  const rowBox = await form.getByTestId("run-lot").first().boundingBox();
  assert(rowBox.x + rowBox.width - (qty.x + qty.width) < 100, "SCU quantity stays at the right of the lot row");

  // Narrow rows fall back to the dropdown
  await page.setViewportSize({ width: 400, height: 1000 });
  await page.waitForSelector(".quality-selector-caret");
  assert((await form.locator(".quality-selector-inline-bar").count()) === 0, "Narrow rows hide the inline bar");
  await form.getByTestId("lot-quality").first().blur();
  await form.getByTestId("lot-quality").first().focus();
  assert((await form.locator(".quality-selector-menu").count()) === 1, "Focusing quality opens the band bar");
  await page.keyboard.press("Tab");
  assert((await form.locator(".quality-selector-menu").count()) === 0, "Tabbing away closes the band bar");
  await form.locator(".quality-selector-control").first().scrollIntoViewIfNeeded();
  const control = await form.locator(".quality-selector-control").first().boundingBox();
  await page.mouse.click(control.x + control.width - 40, control.y + control.height / 2);
  assert((await form.locator(".quality-selector-menu").count()) === 1, "Clicking anywhere on the quality field opens the band bar");
  await form.locator(".quality-selector-menu .band-chip[data-band='2']").click();
  assert((await form.locator(".quality-selector-menu").count()) === 0, "Picking a band closes the dropdown");
  assert((await form.getByTestId("lot-quality").first().inputValue()) === "553", "Gold band 2 chip sets 553");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.waitForSelector(".quality-selector-inline-bar");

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

  await page.getByTestId("band-filter").click();
  await page.locator("#entry-list .band-filter-stop[data-band=\"8\"] .band-filter-tag").click();
  await page.waitForTimeout(400);
  const filtered = await page.locator("#entry-list .entry-row").count();
  assert(filtered >= 1, "band 8 filter returned nothing");
  const stillB4 = await page
    .locator("#entry-list .entry-row .band-badge.band-tone-4")
    .count();
  assert(stillB4 === 0, "band 8 filter still shows band 4 rows");
  await page.getByTestId("band-all").click();
  await page.keyboard.press("Escape");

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
