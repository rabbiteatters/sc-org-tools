/**
 * Browser check for picked up (looted) items: picked up stock added from the Storage page,
 * one-click quality 0 and 500, Picked up tag in the ledger, summaries and
 * inventory. Works against the real app and the static preview.
 * Usage: BASE_URL=http://127.0.0.1:3200 node scripts/e2e-picked-up.mjs
 *        BASE_URL=http://127.0.0.1:3201/sc-org-tools node scripts/e2e-picked-up.mjs
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3200");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "dark",
});

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  const openTab = (name) =>
    page.getByRole("tab", { name, exact: true }).click();

  await openTab("Add entry");
  const mined = page.locator("#add-entry form");
  assert(
    (await mined.locator(".source-toggle").count()) === 0,
    "the mining form no longer offers a source choice",
  );
  assert(
    (await mined.locator("label.field", { hasText: "Stored at" }).count()) === 1,
    "location is labelled Stored at",
  );

  await page.getByRole("link", { name: "Storage", exact: true }).first().click();
  await page.waitForURL(/\/storage\/?$/);
  await page.getByTestId("add-picked-up").click();
  const form = page.getByTestId("picked-up-form").locator("form");
  await form.waitFor();
  assert(
    (await form.locator(".source-toggle").count()) === 0,
    "picked up form has no source choice",
  );

  const materialInput = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  await materialInput.click();
  await materialInput.fill("Iron (Ore)");
  await page
    .locator(".material-selector-option", { hasText: "Iron" })
    .first()
    .locator(".material-state-btn.form-badge-raw")
    .click();
  await page.locator("#picked-up-heading").click();

  assert(
    (await form.locator(".lot-band-select").count()) === 0,
    "picked up mode must hide the per-ore band picker",
  );
  const choices = await form.locator(".picked-up-choice").allInnerTexts();
  assert(choices.length === 2, `expected 2 quality choices, got ${choices.length}`);
  assert(
    /0/.test(choices[0]) && /500/.test(choices[1]),
    `choices: ${choices.join("|")}`,
  );

  await form.getByTestId("lot-quantity").first().fill("7");
  await form.getByRole("button", { name: "Add picked up" }).click();
  const dialog = page.getByTestId("form-error-dialog");
  await dialog.waitFor();
  assert(/0 or 500/.test(await dialog.innerText()), "popup asks for 0 or 500");
  assert(
    (await form.locator(".picked-up-choices.is-invalid").count()) === 1,
    "unchosen picked up quality gets a red border",
  );
  await dialog.getByRole("button").click();

  await form.locator('.picked-up-choice[data-quality="500"]').click();
  assert(
    (await form.locator('.picked-up-choice[data-quality="500"]').getAttribute("aria-checked")) === "true",
    "500 choice should set quality 500",
  );
  await form.getByRole("button", { name: "Add picked up" }).click();
  await form.getByText(/Picked up stock added/).waitFor({ timeout: 20_000 });

  await form.locator('.picked-up-choice[data-quality="0"]').click();
  await form.getByTestId("lot-quantity").first().fill("4");
  await form.getByRole("button", { name: "Add picked up" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="picked-up-form"] .form-success').length > 0,
    undefined,
    { timeout: 20_000 },
  );

  await page.getByRole("link", { name: "Mining", exact: true }).first().click();
  await page.waitForURL((url) => !/\/storage/.test(url.pathname));
  await openTab("View entry list");
  const pickedRows = page.locator("#entry-list .entry-row", {
    has: page.locator(".source-tag"),
  });
  const rowTexts = await pickedRows.allInnerTexts();
  assert(
    rowTexts.some((t) => /B2/.test(t) && /500/.test(t)),
    "quality 500 row should show band B2 and 500",
  );
  assert(
    rowTexts.some((t) => /B1/.test(t) && /\b0\b/.test(t)),
    "quality 0 row should show band B1 and 0",
  );
  assert(
    (await pickedRows
      .locator(".band-badge.band-tone-2")
      .count()) >= 1 &&
      (await pickedRows.locator(".band-badge.band-tone-1").count()) >= 1,
    "picked up rows keep their band colours",
  );

  await openTab("View storage");
  await page
    .locator("#storage .storage-link", { hasText: "Iron" })
    .first()
    .click();
  const stock = await page.getByTestId("storage-detail").innerText();
  assert(/picked up/i.test(stock), "storage detail should mention picked up stock");
  await openTab("View entry list");
  await page.getByTestId("stock-lists").waitFor({ state: "visible" });

  await pickedRows.first().getByTestId("entry-edit").click();
  const edit = page.getByTestId("entry-edit-dialog").locator("form");
  assert(
    (await edit.locator(".picked-up-choice").count()) === 2,
    "edit form should show the 0 / 500 choices",
  );
  await edit.getByRole("button", { name: "Cancel" }).click();

  console.log("e2e-picked-up: ok");
} finally {
  await browser.close();
}