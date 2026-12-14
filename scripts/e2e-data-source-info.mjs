/**
 * Data source notes live in an info popup at the top right of Add entry.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-data-source-info.mjs
 */
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const panel = page.locator("#add-entry");
  assert((await panel.locator(".minables-status").count()) === 0, "Source notes should be hidden until the popup opens");

  const button = panel.getByTestId("data-source-info");
  const heading = await panel.getByRole("heading", { name: "Add entry" }).boundingBox();
  const box = await button.boundingBox();
  const panelBox = await panel.locator("section.panel").first().boundingBox();
  assert(box && heading && box.y < heading.y + heading.height + 20, "Info button sits in the header row");
  assert(box.x + box.width > panelBox.x + panelBox.width - 80, "Info button sits at the right edge of the panel");

  await button.click();
  const card = panel.getByRole("dialog", { name: "Data sources" });
  await card.waitFor();
  const text = await card.innerText();
  assert(/Materials source: UEX/.test(text) && /Quality tables: scmdb/i.test(text), `Popup should list both sources: ${text}`);

  await page.keyboard.press("Escape");
  assert((await card.count()) === 0, "Escape closes the popup");
  await button.click();
  await page.locator("h1").first().click();
  assert((await card.count()) === 0, "Clicking outside closes the popup");

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log("e2e-data-source-info: ok");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
