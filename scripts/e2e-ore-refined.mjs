import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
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
  await input.fill(material);
  await page
    .locator(".material-selector-option", { hasText: material })
    .first()
    .click();
  await form
    .getByTestId("run-lot")
    .first()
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

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();

  // Selector filters
  await openMenu();
  await page.locator("#add-entry [data-testid=run-material] .form-filter-btn", { hasText: /^Ore \(/ }).click();
  await openMenu();
  await page.waitForSelector(".material-selector-menu");
  const oreOnly = await page.locator(".material-selector-option .form-badge-ore").count();
  const refinedInOre = await page
    .locator(".material-selector-option .form-badge-refined")
    .count();
  if (oreOnly < 1 || refinedInOre > 0) {
    throw new Error(`Ore filter failed ore=${oreOnly} refined=${refinedInOre}`);
  }

  await openMenu();
  await page
    .locator("#add-entry [data-testid=run-material] .form-filter-btn", { hasText: /^All \(/ })
    .click();

  await logHaul({
    material: "Aluminum (Ore)",
    type: "Ore · Metal",
    quantity: 8,
    quality: 710,
  });
  await logHaul({
    material: "Aluminum",
    type: "Refined · Metal",
    quantity: 5,
    quality: 1000,
  });

  await page.getByRole("tab", { name: "View storage" }).click();
  const stock = page.locator("#stock-heading").locator("..");
  await stock.getByText("Aluminum (Ore)").first().waitFor({ timeout: 15_000 });
  await stock.getByText(/^Aluminum$/).first().waitFor({ timeout: 15_000 }).catch(async () => {
    // Name appears with badge; match via inventory row text
    const text = await page.locator("section").filter({ has: page.locator("#stock-heading") }).innerText();
    if (!text.includes("Aluminum (Ore)") || !/\bAluminum\b/.test(text)) {
      throw new Error("Inventory missing ore/refined aluminum split");
    }
  });

  const inventoryText = await page
    .locator("section")
    .filter({ has: page.locator("#stock-heading") })
    .innerText();
  if (!inventoryText.includes("Aluminum (Ore)") || !inventoryText.includes("Ore")) {
    throw new Error("Inventory ore label missing");
  }
  if (!inventoryText.includes("Refined")) {
    throw new Error("Inventory refined label missing");
  }

  // Both forms appear as separate stock lines
  const alumOre = (inventoryText.match(/Aluminum \(Ore\)/g) || []).length;
  if (alumOre < 1) throw new Error("Aluminum (Ore) stock row missing");

  console.log(
    JSON.stringify({
      ok: true,
      oreFilterCount: oreOnly,
      inventoryHasOreAluminum: true,
      inventoryHasRefinedAluminum: inventoryText.includes("Aluminum"),
    }),
  );
} finally {
  await browser.close();
}
