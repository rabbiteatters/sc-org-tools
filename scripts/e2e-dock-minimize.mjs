/**
 * Material dock can be minimized (top right) to just the search bar.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-dock-minimize.mjs
 * Optional: SCREENSHOT=/tmp/dock-minimized.png
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  const dock = page.getByTestId("stock-lists");
  const toggle = page.getByTestId("stock-minimize");
  const search = page.getByTestId("stock-search");
  await dock.waitFor();

  const visibleParts = async () => ({
    grid: await dock.locator(".stock-grid").isVisible(),
    mode: await dock.getByTestId("stock-mode").isVisible(),
    bands: await dock.getByTestId("stock-bands-toggle").isVisible(),
    search: await search.isVisible(),
  });
  const full = await visibleParts();
  assert(full.grid && full.mode && full.bands && full.search, `Dock starts expanded: ${JSON.stringify(full)}`);
  const fullHeight = (await page.locator(".stock-dock").boundingBox()).height;

  // The toggle sits at the top right of the dock.
  const dockBox = await page.locator(".stock-dock").boundingBox();
  const toggleBox = await toggle.boundingBox();
  assert(toggleBox.x + toggleBox.width > dockBox.x + dockBox.width - 40, "Toggle is at the right edge");
  assert(toggleBox.y < dockBox.y + 60, "Toggle is at the top");

  await search.fill("gold");
  await toggle.click();
  const min = await visibleParts();
  assert(min.search && !min.grid && !min.mode && !min.bands, `Only the search bar remains: ${JSON.stringify(min)}`);
  assert((await toggle.getAttribute("aria-expanded")) === "false", "Toggle reports collapsed");
  const minHeight = (await page.locator(".stock-dock").boundingBox()).height;
  assert(minHeight < fullHeight / 2, `Dock shrinks (${minHeight} vs ${fullHeight})`);
  assert((await search.inputValue()).startsWith("gold"), "Search text is kept while minimized");

  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT, clip: { x: 0, y: 0, width: 1280, height: 300 } });

  await toggle.click();
  const again = await visibleParts();
  assert(again.grid && again.mode && again.bands, `Dock expands again: ${JSON.stringify(again)}`);
  await search.fill("");
  assert((await dock.locator(".stock-grid li").count()) > 3, "Materials listed again");

  await page.setViewportSize({ width: 390, height: 844 });
  await toggle.click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `No horizontal overflow at 390px (${overflow})`);
  assert(!(await dock.locator(".stock-grid").isVisible()), "Minimized at 390px");

  // Bands reference fits the dock width instead of scrolling sideways.
  await toggle.click();
  await dock.getByTestId("stock-bands-toggle").click();
  const ref = dock.getByTestId("stock-band-ref");
  const refBox = await ref.boundingBox();
  const chipBoxes = await ref.locator("li").evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    }),
  );
  assert(chipBoxes.length === 8, "Eight band chips in the reference");
  assert(
    chipBoxes.every((box) => box.left >= refBox.x - 1 && box.right <= refBox.x + refBox.width + 1),
    "Band reference chips stay inside the dock at 390px",
  );
  assert(
    (await ref.evaluate((node) => node.scrollWidth <= node.clientWidth)),
    "Band reference does not scroll horizontally",
  );

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ ok: true }));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
