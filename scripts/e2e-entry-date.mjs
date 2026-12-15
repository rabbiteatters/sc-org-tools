import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:4174/sc-org-tools";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(`${base}/#entry-list`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.locator("#entry-list [data-testid=entry-run]").first().waitFor({ timeout: 30_000 });
  const all = await page.locator("#entry-list [data-testid=entry-run]").count();
  assert(all >= 2, `Need at least 2 entries, got ${all}`);

  await page.getByTestId("entry-group-day").click();
  const dayGroups = await page.getByTestId("entry-date-group-label").allInnerTexts();
  assert(dayGroups.length >= 1, `Day groups: ${dayGroups}`);
  assert(!(await page.locator("#entry-list .band-group").count()), "Day grouping should not show band groups");

  await page.getByTestId("entry-group-week").click();
  assert((await page.getByTestId("entry-date-group").count()) >= 1, "Week groups should appear");

  await page.getByTestId("entry-group-month").click();
  assert((await page.getByTestId("entry-date-group").count()) >= 1, "Month groups should appear");

  await page.getByTestId("entry-group-none").click();
  assert((await page.getByTestId("entry-date-group").count()) === 0, "None clears date groups");

  const firstWhen = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  // Pick a far-future range so the list empties.
  await page.getByTestId("entry-date-from").fill("2099-01-01");
  await page.getByTestId("entry-date-to").fill("2099-12-31");
  await page.getByText("No entries in this date range.").waitFor();
  assert((await page.locator("#entry-list [data-testid=entry-run]").count()) === 0, "Future range should hide all entries");
  await page.getByTestId("entry-date-clear").click();
  assert((await page.locator("#entry-list [data-testid=entry-run]").count()) === all, "Clear restores the list");

  await page.getByTestId("entry-sort-oldest").click();
  const oldestFirst = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  await page.getByTestId("entry-sort-newest").click();
  const newestFirst = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  assert(oldestFirst !== newestFirst || all === 1, `Sort should change order when dates differ: ${oldestFirst} vs ${newestFirst}; seed ${firstWhen}`);

  console.log(JSON.stringify({ ok: true, entries: all, dayGroups: dayGroups.length }));
} finally {
  await browser.close();
}
