/**
 * Browser check for picked up (looted) items: Mined / Picked up source toggle,
 * one-click quality 0 and 500, Picked up tag in the ledger, summaries and
 * inventory. Works against the real app and the static preview.
 * Usage: BASE_URL=http://127.0.0.1:3200 node scripts/e2e-picked-up.mjs
 *        BASE_URL=http://127.0.0.1:3201/sc-org-tools node scripts/e2e-picked-up.mjs
 */
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3200";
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
  const form = page.locator("#add-entry form");

  const materialInput = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  await materialInput.click();
  await materialInput.fill("Iron (Ore)");
  await page
    .locator(".material-selector-option", { hasText: "Iron" })
    .first()
    .locator(".material-state-btn.form-badge-raw")
    .click();
  await page.locator("#add-entry h2").click();

  assert(
    (await form.locator(".source-toggle [role=radio]").count()) === 2,
    "source toggle should offer Mined and Picked up",
  );
  assert(
    (await form.locator(".source-toggle [aria-checked=true]").innerText()) ===
      "Mined",
    "Mined should be the default source",
  );
  assert(
    (await form.locator(".lot-band-select option").count()) === 9,
    "mined mode offers the 8 per-ore bands in the band picker",
  );

  await form.getByRole("radio", { name: "Picked up" }).click();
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
  assert(
    await form.getByRole("button", { name: "Add entry" }).isDisabled(),
    "submit stays disabled until 0 or 500 is chosen",
  );

  await form.locator('.picked-up-choice[data-quality="500"]').click();
  assert(
    (await form.locator('.picked-up-choice[data-quality="500"]').getAttribute("aria-checked")) === "true",
    "500 choice should set quality 500",
  );
  const tags = page.locator("#entry-list .entry-row .source-tag");
  const before = await tags.count();
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.waitForFunction(
    (n) => document.querySelectorAll("#entry-list .entry-row .source-tag").length > n,
    before,
    { timeout: 20_000 },
  );

  await form.getByRole("radio", { name: "Picked up" }).click();
  await form.locator('.picked-up-choice[data-quality="0"]').click();
  await form.getByTestId("lot-quantity").first().fill("4");
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.waitForFunction(
    (n) => document.querySelectorAll("#entry-list .entry-row .source-tag").length > n,
    before + 1,
    { timeout: 20_000 },
  );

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

  await pickedRows.first().getByRole("button", { name: "Edit" }).click();
  const edit = page.locator("#entry-list .entry-row form");
  assert(
    (await edit.locator(".source-toggle [aria-checked=true]").innerText()) ===
      "Picked up",
    "edit form should keep the Picked up source",
  );
  assert(
    (await edit.locator(".picked-up-choice").count()) === 2,
    "edit form should show the 0 / 500 choices",
  );
  await edit.getByRole("button", { name: "Cancel" }).click();

  console.log("e2e-picked-up: ok");
} finally {
  await browser.close();
}