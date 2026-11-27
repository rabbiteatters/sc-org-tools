import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

try {
  await page.goto(base, { waitUntil: "networkidle" });
  const form = page.locator("#log-haul form");
  await form.getByPlaceholder("Quantanium").fill("Quantanium");
  await form.getByPlaceholder("Inert / ore / gem").fill("volatile");
  await form.locator('input[name="quantity"]').fill("12.5");
  await form.locator('input[name="quality"]').fill("91.2");
  await form.getByPlaceholder("Lyria / Aaron Halo").fill("Lyria");
  await form.getByPlaceholder("Friday night run").fill("e2e-mining");
  await form
    .getByPlaceholder("Rocks, ship loadout, market notes…")
    .fill("Automated mining check");
  await form.getByRole("button", { name: "Log haul" }).click();
  await page
    .locator("#ledger")
    .getByRole("heading", { name: "Quantanium" })
    .first()
    .waitFor({ timeout: 15000 });
  const body = await page.locator("body").innerText();
  if (!body.includes("Quantanium") || !body.includes("91.2")) {
    throw new Error("Mining entry did not appear after save");
  }
  if (!body.includes("By material")) {
    throw new Error("Material summary missing");
  }
  console.log(JSON.stringify({ ok: true, step: "mining-create" }));
} finally {
  await browser.close();
}
