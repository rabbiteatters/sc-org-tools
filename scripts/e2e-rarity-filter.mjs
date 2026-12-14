import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3200";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

const count = async (locator) => Number((await locator.innerText()).match(/\((\d+)\)/)?.[1] ?? NaN);

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const scope = page.locator("#add-entry");
  await scope.locator("[data-testid=run-material] .material-selector-control input").first().click();
  await page.waitForSelector(".material-selector-menu");
  const rarityRow = scope.locator(".rarity-filter-row");
  const buttons = rarityRow.locator(".form-filter-btn");
  const labels = (await buttons.allInnerTexts()).map((text) => text.trim());
  const counts = Object.fromEntries(
    labels.map((label) => [label.replace(/\s*\(\d+\)$/, ""), Number(label.match(/\((\d+)\)/)?.[1] ?? NaN)]),
  );
  const unknownCount = counts.Unknown ?? 0;
  const allRarityTotal = Object.entries(counts)
    .filter(([key]) => !/^All/.test(key))
    .reduce((sum, [, value]) => sum + value, 0);

  async function visibleOptions() {
    await scope.locator("[data-testid=run-material] .material-selector-control input").first().click();
    await page.waitForSelector(".material-selector-menu");
    return scope.locator(".material-selector-option");
  }

  const result = { counts, unknownCount };
  const formButtons = scope.locator("[data-testid=run-material] .form-filter-row:not(.rarity-filter-row) .form-filter-btn");
  const totalAll = await count(formButtons.filter({ hasText: /^All \(/ }).first());
  if (allRarityTotal !== totalAll) {
    throw new Error(`Rarity counts ${allRarityTotal} should add up to all materials ${totalAll}: ${labels.join(", ")}`);
  }

  if (unknownCount > 0) {
    await rarityRow.locator(".form-filter-btn", { hasText: /^Unknown \(/ }).click();
    const options = await visibleOptions();
    const shown = await options.count();
    const unknownBadges = await scope.locator(".material-selector-option .rarity-badge-unknown").count();
    const otherBadges = await scope
      .locator(".material-selector-option .rarity-badge:not(.rarity-badge-unknown)")
      .count();
    result.unknownShown = shown;
    result.unknownBadges = unknownBadges;
    if (shown !== unknownCount || unknownBadges !== shown || otherBadges > 0) {
      throw new Error(
        `Unknown filter wrong: button=${unknownCount} options=${shown} unknownBadges=${unknownBadges} otherBadges=${otherBadges}`,
      );
    }
    for (const form of ["Unrefined", "Refined"]) {
      await formButtons.filter({ hasText: new RegExp(`^${form} \\(`) }).click();
      const n = await (await visibleOptions()).count();
      const wrong = await scope
        .locator(".material-selector-option .rarity-badge:not(.rarity-badge-unknown)")
        .count();
      result[`unknown+${form}`] = n;
      if (wrong > 0) throw new Error(`Unknown + ${form} leaked other rarities`);
    }
    await formButtons.filter({ hasText: /^All \(/ }).first().click();
  }

  await rarityRow.locator(".form-filter-btn", { hasText: /^All rarities/ }).click();
  const allShown = await (await visibleOptions()).count();
  result.allShown = allShown;
  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ ok: true, ...result }));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
