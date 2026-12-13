import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

async function logHaul({ material, type, quantity, quality }) {
  const form = page.locator("#add-run form");
  const input = form.locator(".material-selector-control input >> nth=0");
  await input.click();
  await input.fill(material);
  await page
    .locator(".material-selector-option", { hasText: material })
    .first()
    .click();
  await form.locator('input[name="quantity"]').fill(String(quantity));
  await form.locator('input[name="quality"]').fill(String(quality));
  const typeVal = await form.locator('input[name="materialType"]').inputValue();
  if (!typeVal) {
    await form.locator('input[name="materialType"]').fill(type);
  }
  await form.getByRole("button", { name: "Add mining run" }).click();
  await page
    .locator("#runs")
    .getByRole("heading", { name: new RegExp(material.replace(/[()]/g, "\\$&")) })
    .first()
    .waitFor({ timeout: 20_000 });
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });

  // Raw filter
  await page.locator("#add-run .form-filter-btn", { hasText: /^Raw \(/ }).click();
  await page.locator("#add-run .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const rawOnly = await page
    .locator(".material-selector-option .form-badge-raw")
    .count();
  const refinedInRaw = await page
    .locator(".material-selector-option .form-badge-refined")
    .count();
  const gemInRaw = await page
    .locator(".material-selector-option .form-badge-gem")
    .count();
  if (rawOnly < 1 || refinedInRaw > 0 || gemInRaw > 0) {
    throw new Error(
      `Raw filter failed raw=${rawOnly} refined=${refinedInRaw} gem=${gemInRaw}`,
    );
  }

  // Gems filter
  await page.locator("#add-run .form-filter-btn", { hasText: /^Gems \(/ }).click();
  await page.locator("#add-run .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const gemOnly = await page
    .locator(".material-selector-option .form-badge-gem")
    .count();
  const rawInGem = await page
    .locator(".material-selector-option .form-badge-raw")
    .count();
  if (gemOnly < 1 || rawInGem > 0) {
    throw new Error(`Gems filter failed gem=${gemOnly} raw=${rawInGem}`);
  }

  // Legendary rarity (with All category)
  await page.locator("#add-run .form-filter-btn", { hasText: /^All \(/ }).first().click();
  await page
    .locator("#add-run .form-filter-btn", { hasText: /^Legendary \(/ })
    .click();
  await page.locator("#add-run .material-selector-control input >> nth=0").click();
  await page.waitForSelector(".material-selector-menu");
  const legendaryBadges = await page
    .locator(".material-selector-option .rarity-badge-legendary")
    .count();
  if (legendaryBadges < 1) {
    throw new Error("Legendary rarity filter returned no legendary badges");
  }

  await page
    .locator("#add-run .form-filter-btn", { hasText: /^All rarities/ })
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
    type: "Gem · Mineral",
    quantity: 3,
    quality: 874,
  });

  const inventoryText = await page
    .locator("section")
    .filter({ has: page.locator("#stock-heading") })
    .innerText();
  if (!inventoryText.includes("Aluminum (Ore)")) {
    throw new Error("Inventory missing Aluminum (Ore)");
  }
  if (!inventoryText.includes("Hadanite")) {
    throw new Error("Inventory missing Hadanite gem");
  }
  if (!inventoryText.includes("Raw") || !inventoryText.includes("Refined")) {
    throw new Error("Inventory missing Raw/Refined badges");
  }
  if (!inventoryText.includes("Gem")) {
    throw new Error("Inventory missing Gem badge");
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
