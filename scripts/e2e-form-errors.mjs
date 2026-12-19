/**
 * Add entry blocks saving on bad selections: red borders plus a popup listing what to fix.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-form-errors.mjs
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: "dark" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  const dialog = page.getByTestId("form-error-dialog");
  const submit = form.getByRole("button", { name: "Add entry" });
  const invalid = (selector) => form.locator(selector).count();

  assert((await invalid("[aria-invalid=true]")) === 0, "No red borders before an attempt");
  await submit.click();
  await dialog.waitFor();
  const text = await dialog.innerText();
  assert(/Choose a material/.test(text), `Popup mentions material: ${text}`);
  assert(/quantity/.test(text) && /quality/.test(text), `Popup mentions quantity and quality: ${text}`);
  assert((await invalid(".material-selector-control.is-invalid")) === 1, "Material gets a red border");
  assert((await invalid(".quality-selector-inline-bar.is-invalid")) === 1, "Quality gets a red border");
  assert((await invalid('.lot-qty input[aria-invalid="true"]')) === 1, "Quantity gets a red border");

  await page.keyboard.press("Escape");
  assert((await dialog.count()) === 0, "Escape closes the popup");
  assert(
    await form.locator('[aria-invalid="true"]').first().evaluate((el) => el === document.activeElement),
    "Focus moves to the first invalid field",
  );

  const input = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  await input.fill("Iron");
  await page.locator(".material-selector-option", { hasText: "Iron" }).first().locator(".material-state-btn.form-badge-raw").click();
  assert((await invalid(".material-selector-control.is-invalid")) === 0, "Red border clears once a material is chosen");

  await form.getByTestId("lot-quantity").first().fill("5");
  await form.getByTestId("lot-quality").first().fill("1200");
  await form.getByTestId("lot-quality").first().press("Escape");
  await submit.click();
  await dialog.waitFor();
  assert(/between 0 and 1000/.test(await dialog.innerText()), "Out of range quality is rejected");
  assert((await invalid(".quality-selector-inline-bar.is-invalid")) === 1, "Out of range quality is red");
  await dialog.getByRole("button").click();

  await form.getByTestId("lot-quality").first().fill("710");
  await form.getByTestId("lot-quality").first().press("Escape");
  assert((await invalid("[aria-invalid=true]")) === 0, "All red borders clear once fixed");
  await submit.click();
  await page.getByText(/Entry added/).waitFor({ timeout: 20_000 });
  assert((await dialog.count()) === 0, "No popup when the entry is valid");

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log("e2e-form-errors: ok");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
