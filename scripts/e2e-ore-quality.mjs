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

async function pickMaterial(name) {
  const form = page.locator("#add-run form");
  const input = form.locator(".material-selector-control input >> nth=0");
  await input.click();
  await input.fill(name);
  await page
    .locator(".material-selector-option", { hasText: name })
    .first()
    .click();
}

async function logHaul({ material, quantity, quality }) {
  const form = page.locator("#add-run form");
  await pickMaterial(material);
  await form.locator('input[name="quantity"]').fill(String(quantity));
  await form.locator('input[name="quality"]').fill(String(quality));
  const live = await form.locator('[data-testid="live-band"]').innerText();
  await form.getByRole("button", { name: "Add mining run" }).click();
  await page
    .locator("#runs .entry-row", { hasText: material })
    .first()
    .waitFor({ timeout: 20_000 });
  return live;
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });

  const form = page.locator("#add-run form");
  await pickMaterial("Iron (Ore)");
  const ironChips = await form.locator(".band-chip-value").allInnerTexts();
  assert(
    ironChips.join(",") === "325,521,664,710,874,907,970,1000",
    `Iron chips: ${ironChips}`,
  );
  await pickMaterial("Gold");
  const goldChips = await form.locator(".band-chip-value").allInnerTexts();
  assert(
    goldChips.join(",") === "264,553,644,786,864,916,959,1000",
    `Gold chips: ${goldChips}`,
  );
  await form.locator(".band-chip.band-tone-4").click();
  assert(
    (await form.locator('input[name="quality"]').inputValue()) === "786",
    "Gold band 4 chip should set quality 786",
  );

  const ironLive = await logHaul({
    material: "Iron (Ore)",
    quantity: 12,
    quality: 710,
  });
  assert(/B4/.test(ironLive) && /710/.test(ironLive), `live band: ${ironLive}`);
  const goldLive = await logHaul({ material: "Gold", quantity: 5, quality: 786 });
  assert(/B4/.test(goldLive), `gold live band: ${goldLive}`);
  await logHaul({ material: "Gold", quantity: 3, quality: 1000 });

  const ledgerText = await page.locator("#runs").innerText();
  assert(/B4/.test(ledgerText) && /B8/.test(ledgerText), "ledger bands missing");

  await page.locator("#runs .band-filter-btn.band-tone-8").click();
  await page.waitForTimeout(400);
  const filtered = await page.locator("#runs .entry-row").count();
  assert(filtered >= 1, "band 8 filter returned nothing");
  const stillB4 = await page
    .locator("#runs .entry-row .band-badge.band-tone-4")
    .count();
  assert(stillB4 === 0, "band 8 filter still shows band 4 rows");
  await page.locator("#runs .band-filter-bar .form-filter-btn").first().click();

  await page.locator("#runs .band-group-toggle input").check();
  await page.waitForTimeout(400);
  assert(
    (await page.locator("#runs .band-group").count()) >= 2,
    "grouping by band should create sections",
  );
  await page.locator("#runs .band-group-toggle input").uncheck();

  const invText = await page
    .locator('section[aria-labelledby="stock-heading"]')
    .innerText();
  assert(/B4/.test(invText) && /B8/.test(invText), "inventory bands missing");
  const sumText = await page
    .locator('section[aria-labelledby="summary-heading"]')
    .innerText();
  assert(/B4/.test(sumText), "summaries should show bands");

  if (screenshot) {
    await pickMaterial("Gold");
    await form.locator('input[name="quality"]').fill("786");
    await page.locator("#add-run h2").click();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    const top = await page.locator("#add-run").boundingBox();
    const stock = await page
      .locator('section[aria-labelledby="stock-heading"]')
      .boundingBox();
    await page.setViewportSize({
      width: 1280,
      height: Math.ceil(stock.y + stock.height + 40),
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    const out = path.resolve(screenshot);
    await mkdir(path.dirname(out), { recursive: true });
    await page.screenshot({
      path: out,
      clip: {
        x: 0,
        y: top.y - 12,
        width: 1280,
        height: stock.y + stock.height - top.y + 24,
      },
    });
    console.log(`wrote ${out}`);
  }  console.log("e2e-ore-quality: ok");
} finally {
  await browser.close();
}
