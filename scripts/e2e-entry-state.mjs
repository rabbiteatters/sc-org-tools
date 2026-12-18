/**
 * Refined / Unrefined sits in the Materials header and applies to the whole entry.
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/e2e-entry-state.mjs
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

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  const state = form.getByTestId("entry-state");
  const radio = (name) => state.getByRole("radio", { name, exact: true });
  const checked = async () => (await state.locator('[aria-checked="true"]').allInnerTexts())[0];
  const blocks = form.getByTestId("run-material");

  assert((await form.getByRole("radio", { name: "Unrefined" }).count()) === 1, "One state toggle for the whole entry");
  assert((await checked()) === "Refined", "New entries start refined");

  const pick = async (block, name) => {
    const input = block.locator(".material-selector-control input").first();
    await input.click();
    for (const chip of await block.locator(".selector-top .category-chip").all()) {
      if ((await chip.getAttribute("aria-pressed")) !== "true") await chip.click();
    }
    await input.fill(name);
    await page.locator(".material-selector-option", { hasText: name }).first().click();
  };

  await pick(blocks.nth(0), "Aluminum");
  await form.getByRole("button", { name: "+ Add material" }).click();
  await pick(blocks.nth(1), "Hadanite");
  assert(
    (await form.getByRole("radio", { name: "Unrefined" }).count()) === 1 && (await form.locator(".run-lot").count()) === 2,
    "Two materials still share one toggle",
  );

  await radio("Unrefined").click();
  assert((await checked()) === "Unrefined", "Unrefined becomes active");
  const notes = await form.locator(".run-state-note").allInnerTexts();
  assert(
    notes.length === 1 && /Refined only/.test(notes[0]),
    `Only the gem should say it is refined only: ${JSON.stringify(notes)}`,
  );
  assert((await blocks.nth(0).locator(".run-state-note").count()) === 0, "Aluminum has an unrefined form");

  await form.getByTestId("lot-quantity").nth(0).fill("5");
  await form.getByTestId("lot-quantity").nth(1).fill("5");
  await form.getByRole("button", { name: "Add entry" }).click();
  const dialog = page.getByTestId("form-error-dialog");
  await dialog.waitFor({ state: "visible", timeout: 5000 });
  assert(
    /Hadanite can only be refined, but unrefined is selected/.test(await dialog.innerText()),
    "Saving a refined-only material with Unrefined selected shows an error popup",
  );
  await dialog.getByRole("button").click();
  assert(
    (await blocks.nth(1).locator(".run-state-note.is-invalid").count()) === 1 &&
      (await blocks.nth(1).locator('.material-selector-control input[aria-invalid="true"]').count()) === 1,
    "The offending material is marked red",
  );

  const firstName = blocks.nth(0).locator(".material-selector-control input").first();
  assert(/Aluminum \(Ore\)/.test(await firstName.inputValue()), "Unrefined shows the unrefined name");
  await radio("Refined").click();
  await page.waitForTimeout(200);
  assert((await firstName.inputValue()) === "Aluminum", "Swapping to refined updates the selected material name");
  assert((await form.locator(".run-state-note").count()) === 0, "Back to refined: no notes");

  await radio("Unrefined").click();
  await form.getByRole("button", { name: "+ Add material" }).click();
  await pick(blocks.nth(2), "Iron");
  assert((await checked()) === "Unrefined", "A new material keeps the entry state");
  const input = blocks.nth(2).locator(".material-selector-control input").first();
  await input.fill("Iro");
  await blocks.nth(2).locator(".material-selector-option", { hasText: "Iron" }).first().locator(".material-state-btn.form-badge-refined").click();
  assert((await checked()) === "Refined", "Picking a refined option chip switches the whole entry");

  if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
  console.log("e2e-entry-state: ok");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
