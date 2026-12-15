import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:4174/sc-org-tools");
﻿import { chromium } from "playwright";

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
  const rowsBefore = await firstGroup.locator("[data-testid=entry-run]").count();
  assert(rowsBefore > 0, "Groups start expanded");
  await firstGroup.getByTestId("entry-date-group-toggle").click();
  assert((await firstGroup.locator("[data-testid=entry-run]").count()) === 0, "Clicking a date heading collapses it");
  assert((await firstGroup.getByTestId("entry-date-group-toggle").getAttribute("aria-expanded")) === "false", "Collapsed heading is aria-expanded false");
  await firstGroup.getByTestId("entry-date-group-toggle").click();
  assert((await firstGroup.locator("[data-testid=entry-run]").count()) === rowsBefore, "Clicking again expands the group");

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
