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

  assert((await page.getByTestId("entry-date-group").count()) >= 1, "Entries should be auto-grouped");
  assert(["day", "week", "month"].includes(await page.getByTestId("entry-list").getAttribute("data-group-by")), "data-group-by should be day, week or month");
  assert((await page.getByTestId("entry-group").count()) === 0, "Group toggles should be gone");
  const firstGroup = page.getByTestId("entry-date-group").first();
  const firstToggle = firstGroup.locator(":scope > .entry-date-group-title [data-testid=entry-date-group-toggle]");
  const rowsBefore = await firstGroup.locator("[data-testid=entry-run]").count();
  assert(rowsBefore > 0, "Groups start expanded");
  await firstToggle.click();
  assert((await firstGroup.locator("[data-testid=entry-run]").count()) === 0, "Clicking a date heading collapses it");
  assert((await firstToggle.getAttribute("aria-expanded")) === "false", "Collapsed heading is aria-expanded false");
  await firstToggle.click();
  assert((await firstGroup.locator("[data-testid=entry-run]").count()) === rowsBefore, "Clicking again expands the group");
  // Multi-week seeds nest days under week parents; multi-month seeds nest weeks under months.
  const parentKinds = await page.locator("#entry-list > [data-testid=entry-date-group]").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-group-kind")),
  );
  assert(parentKinds.every((kind) => ["day", "week", "month"].includes(kind)), `Unexpected parent kinds: ${parentKinds}`);

  await page.getByTestId("entry-date-from").fill("2099-01-01");
  await page.getByTestId("entry-date-to").fill("2099-12-31");
  await page.getByText("No entries in this date range.").waitFor();
  assert((await page.locator("#entry-list [data-testid=entry-run]").count()) === 0, "Future range should hide all entries");
  await page.getByTestId("entry-date-clear").click();
  assert((await page.locator("#entry-list [data-testid=entry-run]").count()) === all, "Clear restores the list");

  const firstWhen = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  await page.getByTestId("entry-sort-oldest").click();
  const oldestFirst = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  await page.getByTestId("entry-sort-newest").click();
  const newestFirst = await page.locator("#entry-list [data-testid=entry-run] .entry-meta").first().innerText();
  assert(oldestFirst !== newestFirst || all === 1, `Sort should change order when dates differ: ${oldestFirst} vs ${newestFirst}; seed ${firstWhen}`);

  console.log(JSON.stringify({ ok: true, entries: all, groupBy: await page.getByTestId("entry-list").getAttribute("data-group-by") }));
} finally {
  await browser.close();
}
