/**
 * Entry list band range filter: two draggable handles on the B1-B8 band bar
 * (mouse, touch, keyboard), chip click, All reset, lot-level matching.
 * Optional: SCREENSHOT=media/entry-band-range.png writes desktop + mobile shots
 * (the mobile one gets a -mobile suffix).
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-band-range.mjs
 */
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const screenshot = process.env.SCREENSHOT;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
  hasTouch: true,
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

const SESSIONS = ["e2e-band-all", "e2e-band-two"];
const run = (session) => page.locator(`#entry-list [data-testid=entry-run]:has-text('${session}')`);
const low = page.locator("#entry-list .band-filter-handle[data-handle=low]");
const high = page.locator("#entry-list .band-filter-handle[data-handle=high]");
const trigger = page.getByTestId("band-filter");
const chip = (band) => page.locator(`#entry-list .band-filter-stop[data-band="${band}"] .band-filter-tag`);
const allButton = page.getByTestId("band-all");
const summary = async () => (await page.getByTestId("band-filter-value").innerText()).trim();
const menu = page.locator("#entry-list .band-filter-menu");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function until(check, message) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`Timed out: ${message}`);
}

async function pickMaterial(block, name) {
  const input = block.locator(".material-selector-control input").first();
  await input.click();
  await input.fill(name);
  await page.locator(".material-selector-option", { hasText: name }).first().click();
}

async function setLot(lot, quality, quantity) {
  await lot.getByTestId("lot-quality").fill(String(quality));
  await lot.getByTestId("lot-quality").press("Escape");
  await lot.getByTestId("lot-quantity").fill(String(quantity));
}

async function addEntry(session, qualities) {
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  await form.getByPlaceholder("Friday night run").fill(session);
  const block = form.getByTestId("run-material").first();
  await pickMaterial(block, "Tungsten");
  const lots = block.getByTestId("run-lot");
  for (let i = 0; i < qualities.length; i += 1) {
    if (i > 0) await block.getByRole("button", { name: "+ Add quality" }).click();
    await setLot(lots.nth(i), qualities[i], 1 + i);
  }
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.getByText(new RegExp(`Entry added \\(${qualities.length} lots?\\)`)).waitFor({ timeout: 15_000 });
}

async function removeSeeded() {
  for (const session of SESSIONS) {
    while ((await run(session).count()) > 0) {
      page.once("dialog", (dialog) => dialog.accept());
      const before = await run(session).count();
      await run(session).first().getByRole("button", { name: "Delete" }).click();
      await until(async () => (await run(session).count()) < before, `${session} deleted`);
    }
  }
}

const bands = async () => [
  (await low.getAttribute("aria-valuetext")).split(",")[0],
  (await high.getAttribute("aria-valuetext")).split(",")[0],
];
const rangeIs = async (expected, message) => {
  const got = (await bands()).join("-");
  assert(got === expected, `${message}: expected ${expected}, got ${got}`);
};
const lotQualities = async (session) =>
  (
    await run(session)
      .locator("[data-testid=entry-lot]")
      .evaluateAll((nodes) => nodes.map((node) => Number(node.getAttribute("data-quality"))))
  ).sort((a, b) => a - b);

/** Centre of a band stop on the track, in page coordinates. */
async function stopPoint(index) {
  const track = await page.locator("#entry-list .band-filter-track").boundingBox();
  return { x: track.x + ((index + 0.5) / 8) * track.width, y: track.y + track.height / 2 };
}

async function dragHandle(handle, toIndex) {
  await handle.scrollIntoViewIfNeeded();
  const rect = await handle.boundingBox();
  const target = await stopPoint(toIndex);
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(target.x, y, { steps: 8 });
  await page.mouse.up();
}

async function touchDrag(cdp, handle, toIndex) {
  const rect = await handle.boundingBox();
  const target = await stopPoint(toIndex);
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let step = 1; step <= 8; step += 1) {
    const px = x + ((target.x - x) * step) / 8;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: px, y }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

try {
  await page.goto(`${base}/#entry-list`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "View entry list" }).click();
  await removeSeeded();

  // One entry with a lot in every band, one with only a B2 lot.
  await addEntry(SESSIONS[0], [100, 450, 650, 750, 850, 920, 970, 1000]);
  await addEntry(SESSIONS[1], [500]);
  await page.getByRole("tab", { name: "View entry list" }).click();
  await run(SESSIONS[0]).waitFor({ timeout: 15_000 });

  assert((await summary()) === "All", "Trigger reads All with no filter");
  assert((await trigger.getAttribute("aria-pressed")) === "false", "Trigger is not highlighted with no filter");
  assert((await menu.count()) === 0, "Menu starts closed");
  await trigger.click();
  await menu.waitFor();
  const labels = await page.locator("#entry-list .band-filter-stop .band-filter-tag").allInnerTexts();
  assert(labels.join(",") === "B1,B2,B3,B4,B5,B6,B7,B8", `Band tags: ${labels}`);
  await rangeIs("B1-B8", "Starts at the full range");
  assert((await allButton.getAttribute("aria-pressed")) === "true", "Full range counts as no filter");
  assert((await lotQualities(SESSIONS[0])).length === 8, "All eight lots listed with no filter");

  // Mouse: drag the left handle from B1 to B5.
  await dragHandle(low, 4);
  await rangeIs("B5-B8", "Dragged min handle");
  assert((await allButton.getAttribute("aria-pressed")) === "false", "All is off while filtered");
  assert((await summary()) === "B5 to B8", `Trigger summarises the range: ${await summary()}`);
  assert((await trigger.getAttribute("aria-pressed")) === "true", "Trigger is highlighted while filtered");
  assert((await run(SESSIONS[1]).count()) === 0, "Entry with only a B2 lot is hidden");
  assert((await lotQualities(SESSIONS[0])).join() === "850,920,970,1000", "Entry keeps only lots in B5-B8");
  assert(/4 more hidden by filters/.test(await run(SESSIONS[0]).innerText()), "Hidden lot note shown");

  // Mouse: drag the right handle left to B6; handles cannot cross.
  await dragHandle(high, 5);
  await rangeIs("B5-B6", "Dragged max handle");
  assert((await lotQualities(SESSIONS[0])).join() === "850,920", "Entry keeps B5 and B6 lots");
  await dragHandle(high, 0);
  await rangeIs("B5-B5", "Max handle stops at the min handle");
  await dragHandle(low, 7);
  await rangeIs("B5-B8", "Stacked min handle can be pulled up");
  await dragHandle(low, 7);
  await rangeIs("B8-B8", "Min handle stops at the max handle");
  await dragHandle(high, 3);
  await rangeIs("B4-B8", "Stacked max handle can be pulled down");
  await chip(4).click();
  await rangeIs("B4-B4", "Chip selects just that band");
  assert((await summary()) === "B4", `Single band summary: ${await summary()}`);
  assert((await lotQualities(SESSIONS[0])).join() === "750", "Only the B4 lot remains");
  await dragHandle(low, 1);
  await rangeIs("B2-B4", "Stacked min handle pulled down");
  assert((await run(SESSIONS[1]).count()) === 1, "B2 entry returns once the range reaches B2");
  assert((await lotQualities(SESSIONS[0])).join() === "450,650,750", "Entry shows its B2-B4 lots");
  await chip(4).click();
  await chip(4).click();
  await rangeIs("B1-B8", "Clicking the only selected band again clears the filter");
  await chip(4).click();
  await dragHandle(low, 6);
  await rangeIs("B4-B7", "Stacked, grabbed handle moved up while the other stays");

  // Keyboard.
  await low.focus();
  await low.press("ArrowLeft");
  await rangeIs("B3-B7", "ArrowLeft lowers min");
  await low.press("ArrowRight");
  await low.press("ArrowRight");
  await rangeIs("B5-B7", "ArrowRight raises min");
  await high.press("ArrowLeft");
  await high.press("ArrowLeft");
  await rangeIs("B5-B5", "Max stops at min on the keyboard");
  await high.press("ArrowLeft");
  await rangeIs("B4-B5", "Stacked: ArrowLeft lowers min even from the max handle");
  await low.press("Home");
  await high.press("End");
  await rangeIs("B1-B8", "Home/End reach the ends");
  assert((await allButton.getAttribute("aria-pressed")) === "true", "Keyboard back to full range is no filter");

  // Chip, then All resets.
  await chip(8).click();
  await rangeIs("B8-B8", "Chip B8");
  assert((await lotQualities(SESSIONS[0])).join() === "1000", "B8 shows only the 1000 lot");
  await allButton.click();
  await rangeIs("B1-B8", "All resets the range");
  assert((await lotQualities(SESSIONS[0])).length === 8, "All shows every lot again");

  // Narrow phone viewport: layout fits, touch drags work.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `No horizontal overflow at 390px (got ${overflow})`);
  await low.scrollIntoViewIfNeeded();
  const menuBox = await menu.boundingBox();
  assert(menuBox.x >= 0 && menuBox.x + menuBox.width <= 390, `Menu fits 390px (${menuBox.x}..${menuBox.x + menuBox.width})`);
  const cdp = await context.newCDPSession(page);
  await touchDrag(cdp, low, 3);
  await rangeIs("B4-B8", "Touch drag of min handle");
  await touchDrag(cdp, high, 5);
  await rangeIs("B4-B6", "Touch drag of max handle");
  assert((await lotQualities(SESSIONS[0])).join() === "750,850,920", "Touch filter applied to lots");

  assert((await summary()) === "B4 to B6", `Touch summary: ${await summary()}`);

  if (screenshot) {
    const mobile = screenshot.replace(/(\.\w+)$/, "-mobile$1");
    await trigger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: mobile });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(300);
    await trigger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: screenshot });
  }

  await allButton.click();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
  await trigger.click();
  await menu.waitFor();
  await page.mouse.click(2, 2);
  await menu.waitFor({ state: "detached" });
  await removeSeeded();
  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ ok: true }));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
