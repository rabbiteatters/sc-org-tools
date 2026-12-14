/**
 * Material selector: Ore / Gem are independent include toggles, rarity is a
 * two-handle range slider (drag or keyboard) plus an Unknown checkbox.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-rarity-filter.mjs
 */
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const scope = page.locator("#add-entry");
  const block = scope.locator("[data-testid=run-material]").first();
  await block.locator(".material-selector-control input").first().click();
  await page.waitForSelector(".material-selector-menu");

  const chips = block.locator(".selector-top .category-chip");
  assert((await chips.count()) === 2, "Only Ore and Gem toggles on top, no All chip");
  for (const chip of await chips.all()) {
    if ((await chip.getAttribute("aria-pressed")) !== "true") await chip.click();
  }
  const kindTotal = async () =>
    (await chips.allInnerTexts()).reduce((sum, text) => sum + Number(text.match(/(\d+)\s*$/)?.[1]), 0);
  const total = await kindTotal();

  const stops = block.locator(".rarity-range-stop");
  const names = (await stops.allInnerTexts()).map((text) => text.trim().split(/\s+/)[0]);
  assert(names.join(",") === "Common,Uncommon,Rare,Epic,Legendary", `Rarity stops: ${names}`);
  const counts = Object.fromEntries(
    (await stops.allInnerTexts()).map((text) => {
      const [label, count] = text.trim().split(/\s+/);
      return [label, Number(count)];
    }),
  );
  const unknownBox = block.locator(".selector-side label", { hasText: /^Unknown/ });
  const unknownCount = (await unknownBox.count()) ? Number((await unknownBox.innerText()).match(/(\d+)\s*$/)[1]) : 0;
  const sum = Object.values(counts).reduce((a, b) => a + b, 0) + unknownCount;
  assert(sum === total, `Rarity counts ${sum} should add up to ${total}`);

  const low = block.locator("[role=slider][data-handle=low]");
  const high = block.locator("[role=slider][data-handle=high]");
  const shown = async () => block.locator(".material-selector-option").count();
  const range = async () => [await low.getAttribute("aria-valuetext"), await high.getAttribute("aria-valuetext")];

  assert((await shown()) === Math.min(total, 120) || (await shown()) > 0, "Full range lists materials");
  assert((await range()).join("-") === "Common-Legendary", "Range starts at Common to Legendary");

  // Drag the top handle down to Rare
  const box = await low.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 75, { steps: 6 });
  await page.mouse.up();
  assert((await range()).join("-") === "Rare-Legendary", `Dragged low handle to Rare: ${await range()}`);
  const dragged = await shown();
  const expectedDragged = counts.Rare + counts.Epic + counts.Legendary + unknownCount;
  assert(dragged === expectedDragged, `Rare..Legendary + unknown should list ${expectedDragged}, got ${dragged}`);

  // Handles cannot cross
  await low.press("End");
  assert((await range()).join("-") === "Legendary-Legendary", `Handles stop at each other: ${await range()}`);

  // Legendary only, unknown off
  if (unknownCount > 0) await unknownBox.click();
  const legendaryOnly = await shown();
  assert(legendaryOnly === counts.Legendary, `Legendary only should list ${counts.Legendary}, got ${legendaryOnly}`);
  assert(
    (await block.locator(".material-selector-option .rarity-badge:not(.rarity-badge-legendary)").count()) === 0,
    "Only legendary badges remain",
  );

  // Widen to Common via the bottom handle; unknown still off
  await low.press("Home");
  const everything = await shown();
  assert(
    everything === Math.min(120, total - unknownCount),
    `Common..Legendary without unknown should list ${total - unknownCount}, got ${everything}`,
  );

  // Click a row label to move the nearest handle
  await stops.filter({ hasText: /^Epic/ }).click();
  assert((await range()).join("-") === "Common-Epic", `Row click moved the high handle: ${await range()}`);

  // Ore and Gem toggle independently
  await chips.filter({ hasText: /^Gem/ }).click();
  assert((await block.locator(".material-selector-option:has(.stock-gem)").count()) === 0, "Gem off hides gems");
  await chips.filter({ hasText: /^Ore/ }).click();
  assert((await shown()) === 0, "Both off lists nothing");

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ ok: true, counts, unknownCount, total }));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
