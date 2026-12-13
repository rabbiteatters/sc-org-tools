import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

try {
  await page.goto(base, { waitUntil: "networkidle" });
  const form = page.locator("#add-run form");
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
  await form.getByRole("button", { name: "Add mining run" }).click();
  await page
    .locator("#runs")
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
  console.log(JSON.stringify({ ok: true, step: "mining-create" }));
} finally {
  await browser.close();
}
