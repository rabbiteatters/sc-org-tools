/**
 * Demo page: context filters, sort, single + multi select.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-location-selector-demo.mjs
 */
import { chromium } from "playwright";
import { siteBase } from "./app-base.mjs";

const base = siteBase("http://127.0.0.1:3000");
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(`${base}/locations`, {
    waitUntil: "networkidle",
    timeout: 120_000,
  });

  const singleRoot = page.getByTestId("demo-location-single");
  const multiRoot = page.getByTestId("demo-location-multi");
  const singleInput = singleRoot.locator('input[role="combobox"]');
  const multiInput = multiRoot.locator('input[role="combobox"]');

  await singleInput.click();
  const singleMenu = singleRoot.locator(".material-selector-menu");
  await singleMenu.waitFor();

  assert(
    (await singleMenu.getByRole("group", { name: "Usage context" }).count()) ===
      1,
    "context filter row should be present",
  );
  assert(
    (await singleMenu.locator(".location-sort-control select").count()) === 1,
    "sort control should be present",
  );

  await singleMenu.getByRole("button", { name: /^ASOP/ }).click();
  const asopCount = await singleMenu.locator(".material-selector-option").count();
  assert(asopCount > 0, "ASOP filter should leave some locations");

  await singleMenu.getByRole("button", { name: /^Stanton/ }).click();
  await singleInput.fill("Port Tressler");
  await singleMenu
    .locator(".material-selector-option")
    .filter({ hasText: /Port Tressler/i })
    .first()
    .click();

  const singleOut = await page.getByTestId("demo-single-output").innerText();
  assert(/Port Tressler/i.test(singleOut), `single output: ${singleOut}`);

  await multiInput.click();
  const multiMenu = multiRoot.locator(".material-selector-menu");
  await multiMenu.waitFor();
  const options = multiMenu.locator(".material-selector-option");
  await options.nth(0).click();
  await options.nth(1).click();
  assert(
    (await multiRoot.locator(".location-chip").count()) >= 2,
    "multi select should show chips",
  );
  const multiOut = await page.getByTestId("demo-multi-output").innerText();
  assert(/Selected \(2\)/.test(multiOut), `multi output: ${multiOut}`);

  assert(errors.length === 0, `page errors: ${errors.join("; ")}`);
  console.log("location-selector-demo ok");
} finally {
  await browser.close();
}
