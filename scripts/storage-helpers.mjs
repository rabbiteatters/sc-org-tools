/** Helpers for driving the Storage category bar from Playwright scripts. */

export const categoryBar = (page) => page.getByTestId("category-bar");
export const categoryChip = (page, group) => categoryBar(page).getByTestId(`category-${group}`);

const menuFor = (page, group) =>
  categoryBar(page).getByRole("group", { name: `${group} sub-categories` });

export async function openMenu(page, group) {
  const chip = categoryChip(page, group);
  if ((await chip.getAttribute("aria-expanded")) !== "true") await chip.click();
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
