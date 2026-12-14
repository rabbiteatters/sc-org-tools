import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

async function logHaul({ material, type, quantity, quality }) {
  const form = page.locator("#add-entry form");
  const input = form.locator(".material-selector-control input >> nth=0");
  await input.click();
  await input.fill(material);
  const option = page
    .locator(".material-selector-option", { hasText: material.replace(/ \((Ore|Raw)\)$/, "") })
    .first();
  if (/\((Ore|Raw)\)$/.test(material)) {
    await option.locator(".material-state-btn.form-badge-raw").click();
  } else {
    await option.click();
  }
  await page.locator("#add-entry h2").click();
  await form.locator('input[name="quantity"]').fill(String(quantity));
  await form.locator('input[name="quality"]').fill(String(quality));
  const kind = await form.locator('[aria-label="Material type"] [aria-checked=true]').innerText();
  const expectedKind = /^(Aphorite|Hadanite|Dolivine|Janalite|Beradom|Carinite|Caranite|Feynmaline|Glacosite|Jaclium|Sadaryx|Saldynium)/.test(material) ? "Gem" : "Ore";
  if (kind !== expectedKind) throw new Error(`Type for ${material} should be ${expectedKind}, got ${kind}`);
  await form.getByRole("button", { name: "Add entry" }).click();
  await page
    .locator("#entry-list")
    .getByRole("heading", {
      name: new RegExp(material.replace(/[()]/g, "\\$&")),
      includeHidden: true,
    })
    .first()
    .waitFor({ state: "attached", timeout: 20_000 });
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();

  // Raw filter
  await page.locator("#add-entry .form-filter-btn", { hasText: /^Unrefined \(/ }).click();
  await page.locator("#add-entry .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const optionCount = await page.locator(".material-selector-option").count();
  const stateChips = await page
    .locator(".material-selector-option .material-state-btn.form-badge-raw")
    .count();
  if (optionCount < 1 || stateChips !== optionCount) {
    throw new Error(
      `Unrefined filter failed: ${optionCount} options, ${stateChips} unrefined chips`,
    );
  }

  // Refined filter keeps gems (they are just refined materials with a marker)
  await page.locator("#add-entry .form-filter-btn", { hasText: /^Refined \(/ }).click();
  await page.locator("#add-entry .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const refinedChips = await page
    .locator(".material-selector-option .material-state-btn.form-badge-refined")
    .count();
  const refinedGems = await page
    .locator(".material-selector-option:has(.stock-gem)")
    .count();
  if (refinedChips < 1 || refinedGems < 1) {
    throw new Error(`Refined filter failed refined=${refinedChips} gems=${refinedGems}`);
  }
  const rawOnly = optionCount;
  const gemOnly = refinedGems;

  // Legendary rarity (with All category)
  await page.locator("#add-entry .form-filter-btn", { hasText: /^All \(/ }).first().click();
  await page
    .locator("#add-entry .form-filter-btn", { hasText: /^Legendary \(/ })
    .click();
  await page.locator("#add-entry .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const legendaryBadges = await page
    .locator(".material-selector-option .rarity-badge-legendary")
    .count();
  if (legendaryBadges < 1) {
    throw new Error("Legendary rarity filter returned no legendary badges");
  }

  await page
    .locator("#add-entry .form-filter-btn", { hasText: /^All rarities/ })
    .click();

  await logHaul({
    material: "Aluminum (Ore)",
    type: "Raw · Metal",
    quantity: 8,
    quality: 710,
  });
  await logHaul({
    material: "Aluminum",
    type: "Refined · Metal",
    quantity: 5,
    quality: 1000,
  });
  await logHaul({
    material: "Hadanite",
    type: "Refined · Mineral",
    quantity: 3,
    quality: 874,
  });

  await page.getByRole("tab", { name: "View storage" }).click();
  const inventoryText = await page
    .locator("section")
    .filter({ has: page.locator("#stock-heading") })
    .innerText();
  if (!/Aluminum/.test(inventoryText) || !/COMMON\s*Aluminum\s*(RAW\s*)?B\d\s*\d+\s*\d+(\.\d+)?\s*SCU/i.test(inventoryText) || !/Aluminum\s*RAW/i.test(inventoryText)) {
    throw new Error(`Inventory should list Aluminum per state and quality, with unrefined tagged Raw: ${inventoryText}`);
  }
  if (/Aluminum \(Ore\)/.test(inventoryText)) {
    throw new Error("Aluminum variants must not be listed separately");
  }
  if (!inventoryText.includes("Hadanite")) {
    throw new Error("Inventory missing Hadanite gem");
  }
  const summaryGems = await page
    .getByTestId("stock-lists")
    .locator(".stock-name[aria-label=\"Hadanite\"]")
    .count();
  if (summaryGems !== 1) {
    throw new Error("Summary gem list missing Hadanite");
  }
  const headersText = async () => (await page.locator(".storage-table thead th").allInnerTexts()).join(" ").replace(/\s+/g, "");
  const lineHeaders = await headersText();
  for (const label of ["Quantity", "Quality"]) {
    if (!new RegExp(label, "i").test(lineHeaders)) {
      throw new Error(`Ungrouped storage table missing ${label} column: ${lineHeaders}`);
    }
  }
  await page.getByTestId("storage-group-name").click();
  const storageHeaders = await headersText();
  for (const label of ["Unrefined", "Refined", "Highestquality"]) {
    if (!new RegExp(label, "i").test(storageHeaders)) {
      throw new Error(`Storage table missing ${label} column: ${storageHeaders}`);
    }
  }

  console.log(
    JSON.stringify({
      ok: true,
      rawFilterCount: rawOnly,
      gemFilterCount: gemOnly,
      legendaryFilterCount: legendaryBadges,
      inventoryHasRawAluminum: true,
      inventoryHasHadanite: true,
    }),
  );
} finally {
  await browser.close();
}
