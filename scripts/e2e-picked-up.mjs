/**
 * Browser check for picked up (looted) items via Storage Add item popup:
 * minable pick opens the Mining layout, quality 0/500, Picked up tags.
 * Works against the real app and the static preview.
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
  await page.getByTestId("add-item").click();
  const dialog = page.getByTestId("add-item-dialog");
  await dialog.waitFor();
  await dialog.getByTestId("add-item-search").fill("Iron");
  await dialog.locator(".add-item-row-name", { hasText: /^Iron$/i }).first().click();
  await dialog.getByTestId("add-item-minable").waitFor();
  // Tall mining form scrolls inside the stage; chrome stays fixed.
  const scrollable = await dialog.evaluate((el) => {
    const stage = el.querySelector("[data-testid=add-item-minable]");
    if (!stage) return { ok: false, reason: "missing minable stage" };
    const style = getComputedStyle(stage);
    const scrollableOverflow = style.overflowY === "auto" || style.overflowY === "scroll";
    if (!scrollableOverflow) return { ok: false, reason: `overflowY=${style.overflowY}` };
    const prev = stage.style.maxHeight;
    stage.style.maxHeight = "240px";
    const can = stage.scrollHeight > stage.clientHeight + 8;
    stage.scrollTop = 120;
    const moved = stage.scrollTop >= 40;
    stage.style.maxHeight = prev;
    return { ok: can && moved, reason: can ? (moved ? "" : "scrollTop stuck") : "content shorter than forced height" };
  });
  assert(scrollable.ok, `Add item minable stage should scroll (${scrollable.reason})`);
  const form = dialog.getByTestId("add-item-minable").locator("form");
  await form.waitFor();
  assert(
    (await form.locator(".source-toggle").count()) === 0,
    "picked up form has no source choice",
  );

  const materialInput = form.getByTestId("run-material").first().locator(".material-selector-control input").first();
  // Iron may already be selected from the catalog pick; ensure unrefined ore.
  await materialInput.click();
  await materialInput.fill("Iron (Ore)");
  await page
    .locator(".material-selector-option", { hasText: "Iron" })
    .first()
    .locator(".material-state-btn.form-badge-raw")
    .click();
  await dialog.getByTestId("add-item-dialog-title").click();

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
  const errorDialog = page.getByTestId("form-error-dialog");
  await errorDialog.waitFor();
  assert(/0 or 500/.test(await errorDialog.innerText()), "popup asks for 0 or 500");
  assert(
    (await form.locator(".picked-up-choices.is-invalid").count()) === 1,
    "unchosen picked up quality gets a red border",
  );
  await errorDialog.getByRole("button").click();

  await form.locator('.picked-up-choice[data-quality="500"]').click();
  assert(
    (await form.locator('.picked-up-choice[data-quality="500"]').getAttribute("aria-checked")) === "true",
    "500 choice should set quality 500",
  );
  await form.getByRole("button", { name: "Add picked up" }).click();
  // Dialog closes after a successful add; reopen for the second lot.
  await page.getByTestId("add-item-dialog").waitFor({ state: "detached", timeout: 20_000 }).catch(() => {});
  await page.getByTestId("add-item").click();
  await page.getByTestId("add-item-dialog").waitFor();
  await page.getByTestId("add-item-search").fill("Iron");
  await page
    .getByTestId("add-item-dialog")
    .locator(".add-item-row-name", { hasText: /^Iron$/i })
    .first()
    .click();
  const form2 = page.getByTestId("add-item-minable").locator("form");
  await form2.waitFor();
  await form2.locator(".material-selector-control input").first().click();
  await form2.locator(".material-selector-control input").first().fill("Iron (Ore)");
  await page
    .locator(".material-selector-option", { hasText: "Iron" })
    .first()
    .locator(".material-state-btn.form-badge-raw")
    .click();
  await form2.locator('.picked-up-choice[data-quality="0"]').click();
  await form2.getByTestId("lot-quantity").first().fill("4");
  await form2.getByRole("button", { name: "Add picked up" }).click();
  await page.getByTestId("add-item-dialog").waitFor({ state: "detached", timeout: 20_000 });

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
