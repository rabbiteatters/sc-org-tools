/**
 * Stored at dropdown: system chips on top (multi-select), location type list on
 * the side; the material dropdown has no state filter.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-location-filter.mjs
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const count = (label) => Number(label.match(/\((\d+)\)/)?.[1] ?? NaN);

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  const input = form.getByPlaceholder(/Where is it stored/);

  await input.click();
  const menu = form.locator(".location-selector .material-selector-menu");
  await menu.waitFor();
  const systems = menu.locator('.selector-top[aria-label="Star system"] .form-filter-btn');
  const types = menu.locator('.selector-side [aria-label="Location type"] .form-filter-btn');
  const options = menu.locator(".material-selector-option");

  const typeLabels = (await types.allInnerTexts()).map((t) => t.trim());
  assert(typeLabels[0] === "All types", `type list should start with All types: ${typeLabels}`);
  assert(
    typeLabels.some((l) => /^Space station/.test(l)) && typeLabels.some((l) => /^Planet hub/.test(l)),
    `type list should offer Space station and Planet hub: ${typeLabels}`,
  );

  const allCount = await options.count();
  await systems.filter({ hasText: /^Stanton/ }).click();
  const stanton = await options.count();
  await systems.filter({ hasText: /^Pyro/ }).click();
  const both = await options.count();
  assert(
    (await systems.filter({ hasText: /^Stanton/ }).getAttribute("aria-pressed")) === "true" &&
      (await systems.filter({ hasText: /^Pyro/ }).getAttribute("aria-pressed")) === "true",
    "Stanton and Pyro can both be selected",
  );
  assert(both > stanton, `Stanton+Pyro (${both}) should list more than Stanton (${stanton})`);
  const groups = await menu.locator(".material-selector-group-label").allInnerTexts();
  assert(
    groups.every((g) => /^(Stanton|Pyro) ·/i.test(g.trim())),
    `Only Stanton and Pyro groups expected: ${groups.slice(0, 5)}`,
  );

  const stationLabel = typeLabels.find((l) => /^Space station/.test(l));
  await types.filter({ hasText: /^Space station/ }).click();
  const stations = await options.count();
  assert(stations > 0 && stations < both, `Space station filter should narrow the list (${stations}/${both})`);
  assert(
    stations === count(await types.filter({ hasText: /^Space station/ }).innerText()),
    `Space station count label should match the list: ${stations} vs ${stationLabel}`,
  );
  assert(
    (await options.filter({ hasText: /Lorville|Area18/ }).count()) === 0,
    "Space station filter must not list planet hubs",
  );

  await types.filter({ hasText: /^All types/ }).click();
  await systems.filter({ hasText: /^All systems/ }).click();
  assert((await options.count()) === allCount, "Clearing both filters restores the full list");

  await options.filter({ hasText: "Port Tressler" }).first().click();
  assert((await input.inputValue()) === "Port Tressler", "Picking a location fills the field");

  const material = form.getByTestId("run-material").first();
  await material.locator(".material-selector-control input").click();
  const materialMenu = material.locator(".material-selector-menu");
  await materialMenu.waitFor();
  assert((await materialMenu.getByText("State", { exact: true }).count()) === 0, "material dropdown has no State filter");
  assert((await materialMenu.getByText("Rarity", { exact: true }).count()) === 1, "material dropdown keeps the Rarity list");

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ ok: true, allCount, stanton, both, stations }));
} finally {
  await browser.close();
}
