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
  const rarityRow = scope.locator('.selector-side [aria-label="Rarity"]');
  const buttons = rarityRow.locator(".category-option");
  const labels = (await buttons.allInnerTexts()).map((text) => text.trim().replace(/\s+(\d+)$/, " ($1)"));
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
  const totalAll = Number(
    (await scope.locator(".selector-top .category-chip", { hasText: /^Ore/ }).innerText()).match(/(\d+)\s*$/)?.[1],
  );
  if (allRarityTotal !== totalAll) {
    throw new Error(`Rarity counts ${allRarityTotal} should add up to all materials ${totalAll}: ${labels.join(", ")}`);
  }

  if (unknownCount > 0) {
    await rarityRow.locator(".category-option", { hasText: /^Unknown/ }).click();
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
  }

  await rarityRow.locator(".category-option", { hasText: /^All rarities/ }).click();
  await rarityRow.locator(".category-option", { hasText: /^Common/ }).click();
  await rarityRow.locator(".category-option", { hasText: /^Legendary/ }).click();
  const multi = await (await visibleOptions()).count();
  result.commonPlusLegendary = multi;
  if (multi !== counts.Common + counts.Legendary) {
    throw new Error(`Common+Legendary should list ${counts.Common + counts.Legendary}, got ${multi}`);
  }
  await rarityRow.locator(".category-option", { hasText: /^All rarities/ }).click();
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
