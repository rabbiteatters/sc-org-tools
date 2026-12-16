import { chromium } from "playwright";

import { appBase } from "./app-base.mjs";
import {
  categoryBar,
  categoryChip,
  clearCategories,
  closeMenu,
  listedRows,
  openMenu,
  setShowEmpty,
  subCount,
  toggleChip,
  toggleSub,
} from "./storage-helpers.mjs";

const base = appBase("http://127.0.0.1:3201/sc-org-tools");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const names = async () =>
  (await page.locator("[data-testid=items-table] .storage-row td:first-child .storage-link").allInnerTexts()).map((s) => s.trim());
const materialNames = async () =>
  (await page.locator("[data-testid=storage-table] .storage-row:not([data-continued]) td:first-child .storage-link").allInnerTexts()).map((s) =>
    s.replace("◆", "").trim(),
  );
const pressed = async (group) => (await categoryChip(page, group).getAttribute("aria-pressed")) === "true";

try {
  await page.goto(`${base}/storage/`, { waitUntil: "networkidle", timeout: 120_000 });
  await categoryBar(page).waitFor();
  await page.getByTestId("items-table").waitFor();

  assert((await page.getByTestId("category-sidebar").count()) === 0, "The left sidebar should be gone");
  assert((await page.getByTestId("category-bar").locator("svg.category-icon").count()) >= 5, "Every category chip should have an icon");
  const barBox = await categoryBar(page).boundingBox();
  const tableBox = await page.getByTestId("items-table").boundingBox();
  assert(barBox.y + barBox.height <= tableBox.y, "Category bar should sit above the results");

  // Default: only items in storage, and every count matches what is listed.
  const allCount = async () =>
    Number((await categoryBar(page).getByTestId("category-all").innerText()).match(/(\d+)\s*$/)?.[1]);
  const stockedTotal = await allCount();
  assert(stockedTotal > 0 && stockedTotal < 100, `Default list should hold only stocked items, got ${stockedTotal}`);
  assert((await page.getByTestId("show-empty").getAttribute("aria-pressed")) === "false", "Show empty starts off");
  assert((await names()).length === stockedTotal, "All items count should equal the rows listed");
  assert((await page.locator("[data-testid=items-table] .storage-row[data-empty]").count()) === 0, "No empty rows by default");
  assert(!(await names()).includes("Ace Interceptor Helmet"), "Empty loot should be hidden by default");
  assert((await categoryChip(page, "Armor").count()) === 0, "Groups with nothing in storage should have no chip");
  const chipCounts = [];
  for (const chip of await categoryBar(page).locator("[data-testid^=category-]:not([data-testid=category-all])").all()) {
    const id = await chip.getAttribute("data-testid");
    if (id.startsWith("category-picked")) continue;
    const group = id.replace("category-", "");
    const count = Number((await chip.innerText()).match(/(\d+)\s*(▾)?$/)?.[1]);
    chipCounts.push(count);
    if ((await chip.getAttribute("aria-haspopup")) === "true") {
      assert((await subCount(page, group)) === count, `${group} dropdown total should equal its chip count`);
      await toggleSub(page, group);
      await closeMenu(page);
    } else {
      await toggleChip(page, group);
    }
    assert((await listedRows(page).count()) === count, `${group} rows should equal its count ${count}`);
    await clearCategories(page);
  }
  assert(chipCounts.reduce((sum, n) => sum + n, 0) === stockedTotal, "Group counts should add up to the All items count");

  await setShowEmpty(page, true);
  await page.getByTestId("items-table").waitFor();
  const total = await allCount();
  assert(total > 900, `All items should cover materials, loot and crafted gear, got ${total}`);
  assert(await categoryBar(page).getByTestId("category-all").getAttribute("aria-pressed") === "true", "All items starts selected");
  for (const group of ["Armor", "Weapons", "Ship components", "Materials", "Currency & medals"]) {
    assert((await categoryChip(page, group).count()) === 1, `Bar should offer ${group}`);
  }
  assert((await names()).length === total, "All items should list every item");

  // Groups with sub-categories offer a hover menu; click selects the whole group.
  assert((await categoryChip(page, "Armor").getAttribute("aria-haspopup")) === "true", "Armor should offer a sub-menu");
  assert((await categoryChip(page, "Currency & medals").getAttribute("aria-haspopup")) === null, "Currency should be a plain chip");
  await toggleChip(page, "Armor");
  assert(await pressed("Armor"), "Clicking Armor should select the whole group");
  assert((await categoryBar(page).getByTestId("category-picked-Armor").innerText()) === "All", "Whole-group pick shows All");
  await toggleChip(page, "Armor");
  assert(!(await pressed("Armor")), "Clicking Armor again should clear the group");

  // One sub-category.
  const helmets = await subCount(page, "Armor", "Helmets");
  await toggleSub(page, "Armor", "Helmets");
  await closeMenu(page);
  let list = await names();
  assert(list.includes("Ace Interceptor Helmet") && list.includes("ADP-mk4 Helmet Woodland"), "Helmets should include loot and crafted helmets");
  assert(!list.includes("Coda Pistol") && !list.includes("Monde Arms"), "Helmets should not include pistols or arms");
  assert(list.length === helmets, `Helmet rows ${list.length} should equal count ${helmets}`);
  assert(await pressed("Armor"), "Armor chip should be active");
  assert(!(await pressed("Weapons")), "Weapons chip should stay inactive");
  assert((await categoryBar(page).getByTestId("category-picked-Armor").innerText()) === "1", "Armor badge should show 1 pick");
  assert(await categoryBar(page).getByTestId("category-all").getAttribute("aria-pressed") === "false", "All items should clear");

  // Two groups at once.
  const pistols = await subCount(page, "Weapons", "Pistols");
  await toggleSub(page, "Weapons", "Pistols");
  await closeMenu(page);
  list = await names();
  assert(list.includes("Ace Interceptor Helmet") && list.includes("Arclight Pistol"), "Multi-group selection should show both");
  assert(!list.includes("Arclight Pistol Battery (30 cap)") && !list.includes("Monde Arms"), "Unselected sub-categories stay hidden");
  assert(list.length === helmets + pistols, `Helmets + pistols ${list.length} should equal ${helmets + pistols}`);

  // Two sub-categories of the same group.
  const arms = await subCount(page, "Armor", "Arms");
  await toggleSub(page, "Armor", "Arms");
  await closeMenu(page);
  list = await names();
  assert(list.includes("Monde Arms"), "Arms should join the selection");
  assert(list.length === helmets + arms + pistols, "Same-group multi select should add rows");
  assert((await categoryBar(page).getByTestId("category-picked-Armor").innerText()) === "2", "Armor badge should show 2 picks");

  // A plain chip joins the selection too.
  await toggleChip(page, "Currency & medals");
  list = await names();
  assert(list.includes("MG Scrip") && list.includes("Ace Interceptor Helmet") && list.includes("Arclight Pistol"), "Currency chip should add to the selection");
  await toggleChip(page, "Currency & medals");
  assert(!(await names()).includes("MG Scrip"), "Currency chip should toggle off");

  // Unticking a sub-category removes just that one.
  await toggleSub(page, "Armor", "Arms");
  await closeMenu(page);
  list = await names();
  assert(!list.includes("Monde Arms") && list.includes("Ace Interceptor Helmet"), "Unticking Arms should keep Helmets");

  // Ticking every sub-category collapses to the whole group.
  await clearCategories(page);
  const armorTotal = await subCount(page, "Armor");
  const armorMenu = await openMenu(page, "Armor");
  const subLabels = await armorMenu.locator(".category-option:not(.category-option-all)").evaluateAll((els) =>
    els.map((el) => el.querySelector("span").textContent.trim()),
  );
  for (const sub of subLabels) await toggleSub(page, "Armor", sub);
  assert((await categoryBar(page).getByTestId("category-picked-Armor").innerText()) === "All", "All sub-categories should read All");
  assert(await armorMenu.getByRole("checkbox", { name: /^All armor/ }).isChecked(), "All armor should be ticked");
  await closeMenu(page);
  assert((await names()).length === armorTotal, "Armor rows should equal the group count");

  // Whole-group tick then untick a sub-category.
  await toggleSub(page, "Armor", "Helmets");
  await closeMenu(page);
  list = await names();
  assert(!list.includes("Ace Interceptor Helmet") && list.includes("Monde Arms"), "Unticking a sub inside a whole group keeps the rest");
  assert(list.length === armorTotal - helmets, "Whole group minus Helmets row count");

  // Sorting still works across a multi selection.
  await page.getByTestId("items-sort").selectOption("name-desc");
  list = await names();
  assert(list[0].localeCompare(list[list.length - 1]) > 0, "Sort Z to A failed");
  await page.getByTestId("items-sort").selectOption("stock");

  // Dropdown closes on Escape and on outside click.
  await openMenu(page, "Weapons");
  await closeMenu(page);
  assert((await categoryBar(page).getByRole("group", { name: "Weapons sub-categories" }).count()) === 0, "Escape should close the menu");
  await openMenu(page, "Weapons");
  await page.getByRole("heading", { name: "Org storage" }).click();
  assert((await categoryBar(page).getByRole("group", { name: "Weapons sub-categories" }).count()) === 0, "Outside click should close the menu");

  // Materials-only selection shows the materials table, with multi sub-category.
  await clearCategories(page);
  await toggleSub(page, "Materials", "Gems");
  await closeMenu(page);
  await page.getByTestId("storage-table").waitFor();
  const gems = await subCount(page, "Materials", "Gems");
  await closeMenu(page);
  assert((await materialNames()).length === gems && gems > 5, "Gems should list only gem rows");
  assert(!(await materialNames()).includes("Iron"), "Iron is not a gem");
  const ore = await subCount(page, "Materials", "Ore");
  await toggleSub(page, "Materials", "Ore");
  await closeMenu(page);
  const gemOre = await materialNames();
  assert(gemOre.length === gems + ore && gemOre.includes("Iron"), "Gems + Ore should both show");
  await page.getByTestId("storage-sort").selectOption("name:desc");
  const sorted = await materialNames();
  assert(sorted[0].localeCompare(sorted[sorted.length - 1]) > 0, "Material sort Z to A failed");

  // Mixing materials with other groups switches to the combined items table.
  await toggleSub(page, "Armor", "Helmets");
  await closeMenu(page);
  await page.getByTestId("items-table").waitFor();
  assert((await page.getByTestId("storage-table").count()) === 0, "Mixed selection should use the items table");
  list = await names();
  assert(list.includes("Iron") && list.includes("Ace Interceptor Helmet") && !list.includes("Monde Arms"), "Mixed selection should combine materials and helmets");

  // All items resets everything.
  await clearCategories(page);
  await page.getByTestId("items-table").waitFor();
  assert((await names()).length === total, "All items should restore the full list");
  assert((await categoryBar(page).locator("[data-testid^=category-picked-]").count()) === 0, "No picks badges after reset");

  // Hiding empties again keeps a selected category visible, even with nothing in it.
  await clearCategories(page);
  await toggleSub(page, "Armor", "Helmets");
  await closeMenu(page);
  await setShowEmpty(page, false);
  assert((await categoryChip(page, "Armor").count()) === 1, "A selected group keeps its chip when its items are hidden");
  assert((await categoryBar(page).getByTestId("category-picked-Armor").count()) === 1, "Selection survives hiding empties");
  assert((await listedRows(page).count()) === 0, "No stocked helmets, so no rows");
  await clearCategories(page);
  assert((await names()).length === stockedTotal, "All items should go back to the stocked list");
  await setShowEmpty(page, true);

  // Phone width: bar wraps, no horizontal scroll, menu stays on screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `Phone layout should not scroll sideways (${overflow}px)`);
  for (const group of ["Armor", "Weapons", "Ship components", "Materials"]) {
    const menu = await openMenu(page, group);
    const box = await menu.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= 390, `${group} menu should fit the phone width: ${JSON.stringify(box)}`);
    await closeMenu(page);
  }
  await toggleSub(page, "Armor", "Helmets");
  await closeMenu(page);
  assert((await page.locator("[data-testid=items-table] .storage-row").count()) === helmets, "Phone selection should filter rows too");

  assert(errors.length === 0, `Page errors: ${errors.join("; ")}`);
  console.log("e2e-storage-categories: ok");
} finally {
  await browser.close();
}
