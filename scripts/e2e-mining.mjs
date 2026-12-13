import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

try {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  const material = form.getByPlaceholder("Quantanium");
  await material.click();
  await material.fill("Quantainium");
  await page.locator(".material-selector-option", { hasText: "Quantainium" }).first().click();
  await form.locator('input[name="quantity"]').fill("12.5");
  await form.locator('input[name="quality"]').fill("710");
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
  if (!body.includes("By material")) {
    throw new Error("Material summary missing");
  }
  const rare = await page.getByTestId("rare-plus-stat").innerText();
  const rareTotal = Number(rare.match(/in storage\s+([\d.]+)/)?.[1]);
  if (!(rareTotal >= 12.5) || !/legendary/i.test(rare) || !/epic/i.test(rare)) {
    throw new Error(`Rare+ stat should count Quantainium stock: ${rare}`);
  }
  await page.goto(`${base}/#storage`, { waitUntil: "networkidle" });
  await page.locator("#stock-heading").waitFor({ state: "visible" });
  if (await page.locator("#add-entry").isVisible()) {
    throw new Error("Only the Storage section should show for /#storage");
  }
  console.log(JSON.stringify({ ok: true, step: "mining-create" }));
} finally {
  await browser.close();
}
