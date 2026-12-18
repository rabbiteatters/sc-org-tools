import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

async function openMenu() {
  if (await page.locator(".material-selector-menu").count()) return;
  await page
    .locator("#add-entry [data-testid=run-material] .material-selector-control input")
    .first()
    .click();
  await page.waitForSelector(".material-selector-menu");
}

async function logHaul({ material, type, quantity, quality }) {
  const form = page.locator("#add-entry form");
  const input = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  await input.click();
  const isGem = /^(Aphorite|Hadanite|Dolivine|Janalite|Beradom|Carinite|Caranite|Feynmaline|Glacosite|Jaclium|Sadaryx|Saldynium)/.test(material);
  for (const chip of await form.getByTestId("run-material").first().locator(".selector-top .category-chip").all()) {
    if ((await chip.getAttribute("aria-pressed")) !== "true") await chip.click();
  }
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
  await form
    .getByTestId("entry-state")
    .getByRole("radio", { name: /\((Ore|Raw)\)$/.test(material) ? "Unrefined" : "Refined", exact: true })
    .click();
  await form.getByTestId("lot-quantity").first().fill(String(quantity));
  await form.getByTestId("lot-quality").first().fill(String(quality));
  await form.getByRole("button", { name: "Add entry" }).click();
  await page
    .locator("#entry-list")
    .getByRole("heading", {
      name: material.replace(/ \((Ore|Raw)\)$/, ""),
      includeHidden: true,
    })
    .first()
    .waitFor({ state: "attached", timeout: 20_000 });
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();

  const top = "#add-entry [data-testid=run-material] .selector-top .category-chip";

  // Ore chip: every option offers an unrefined chip
  await openMenu();
  const setKinds = async (ore, gem) => {
    for (const [name, want] of [["Ore", ore], ["Gem", gem]]) {
      const chip = page.locator(top, { hasText: new RegExp(`^${name}`) });
      if (((await chip.getAttribute("aria-pressed")) === "true") !== want) await chip.click();
    }
  };
  assert(
    (await page.locator(top, { hasText: /^All/ }).count()) === 0,
    "Ore and Gem are separate toggles with no All chip",
  );
  await setKinds(true, false);
  const optionCount = await page.locator(".material-selector-option").count();
  const stateChips = await page
    .locator(".material-selector-option .material-state-btn.form-badge-raw")
    .count();
  if (optionCount < 1 || stateChips < 1) {
    throw new Error(`Ore chip failed: ${optionCount} options, ${stateChips} unrefined chips`);
  }

  // Gem chip alone keeps gems (they are just refined materials with a marker)
  await setKinds(false, true);
  const refinedChips = await page
    .locator(".material-selector-option .material-state-btn.form-badge-refined")
    .count();
  const refinedGems = await page
    .locator(".material-selector-option:has(.stock-gem)")
    .count();
  if (refinedChips < 1 || refinedGems < 1) {
    throw new Error(`Gem chip failed refined=${refinedChips} gems=${refinedGems}`);
  }
  const gemOnly = refinedGems;

  // Ore and Gem together list both
  await setKinds(true, true);
  const both = await page.locator(".material-selector-option").count();
  const bothGems = await page.locator(".material-selector-option:has(.stock-gem)").count();
  if (both <= bothGems || bothGems < 1) {
    throw new Error(`Ore+Gem together should list ores and gems: total=${both} gems=${bothGems}`);
  }
  const rawOnly = optionCount;

  // Legendary rarity (with All category)
  await openMenu();
  await page.locator("#add-entry [data-testid=run-material] [role=slider][data-handle=low]").press("End");
  await openMenu();
  await page.waitForSelector(".material-selector-menu");
  const legendaryBadges = await page
    .locator(".material-selector-option .rarity-badge-legendary")
    .count();
  if (legendaryBadges < 1) {
    throw new Error("Legendary rarity filter returned no legendary badges");
  }

  await openMenu();
  await page.locator("#add-entry [data-testid=run-material] [role=slider][data-handle=low]").press("Home");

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
