/** Helpers for driving the Storage category bar from Playwright scripts. */

export const categoryBar = (page) => page.getByTestId("category-bar");
export const categoryChip = (page, group) => categoryBar(page).getByTestId(`category-${group}`);

const menuFor = (page, group) =>
  categoryBar(page).getByRole("group", { name: `${group} sub-categories` });

export async function openMenu(page, group) {
  const chip = categoryChip(page, group);
  // Sub-menus open on hover; caret click is the touch fallback.
  if ((await chip.getAttribute("aria-expanded")) !== "true") {
    await chip.hover();
    if ((await chip.getAttribute("aria-expanded")) !== "true") {
      await categoryBar(page).getByTestId(`category-caret-${group}`).click();
    }
  }
  await menuFor(page, group).waitFor();
  return menuFor(page, group);
}

export async function closeMenu(page) {
  await page.keyboard.press("Escape");
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Ticks (or unticks) one sub-category, or "All <group>" when sub is null. */
export async function toggleSub(page, group, sub = null) {
  const menu = await openMenu(page, group);
  const label = sub ?? `All ${group.toLowerCase()}`;
  await menu.getByRole("checkbox", { name: new RegExp(`^${escape(label)}\\s*\\d+$`) }).click();
}

/** Item count shown beside a sub-category (or the whole group when sub is null). */
export async function subCount(page, group, sub = null) {
  const menu = await openMenu(page, group);
  const label = sub ?? `All ${group.toLowerCase()}`;
  const text = await menu.locator("label", { hasText: new RegExp(`^\\s*${escape(label)}\\s*\\d+\\s*$`) }).first().innerText();
  return Number(text.match(/(\d+)\s*$/)?.[1]);
}

/** Toggles a group chip that has no sub-categories, such as "Currency & medals". */
export async function toggleChip(page, group) {
  await categoryChip(page, group).click();
}

export async function clearCategories(page) {
  await categoryBar(page).getByTestId("category-all").click();
}

/** The Storage page lists only stocked items until "Show empty" is on. */
export async function setShowEmpty(page, on) {
  const button = page.getByTestId("show-empty");
  if (((await button.getAttribute("aria-pressed")) === "true") !== on) await button.click();
}

/** Rows currently listed, whichever table the selection shows. */
export function listedRows(page) {
  return page.locator("[data-testid=items-table] .storage-row, [data-testid=storage-table] .storage-row:not([data-continued])");
}