import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
});

const RUN = "#entry-list [data-testid=entry-run]:has-text('e2e-runs')";
const LOT = `${RUN} [data-testid=entry-lot]`;

async function until(check, message) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`Timed out: ${message}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function pickMaterial(block, name) {
  const input = block.locator(".material-selector-control input").first();
  await input.click();
  await input.fill(name);
  await page.locator(".material-selector-option", { hasText: name }).first().click();
}

async function setLot(lot, { form, quality, quantity }) {
  if (form) {
    await lot
      .locator("xpath=ancestor::form")
      .getByTestId("entry-state")
      .getByRole("radio", { name: form, exact: true })
      .click();
  }
  await lot.getByTestId("lot-quality").fill(String(quality));
  await lot.getByTestId("lot-quality").press("Escape");
  await lot.getByTestId("lot-quantity").fill(String(quantity));
}

async function lotSummary(material) {
  const items = await page
    .locator(`${RUN} .entry-material`, { has: page.locator("h4", { hasText: material }) })
    .locator("[data-testid=entry-lot]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        form: node.getAttribute("data-form"),
        quality: Number(node.getAttribute("data-quality")),
        qty: Number(node.querySelector(".entry-lot-qty strong").textContent),
      })),
    );
  return items;
}

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.goto(`${base}/#entry-list`, { waitUntil: "networkidle" });
  while ((await page.locator(RUN).count()) > 0) {
    page.once("dialog", (dialog) => dialog.accept());
    const before = await page.locator(RUN).count();
    await page.locator(RUN).first().getByRole("button", { name: "Delete" }).click();
    await until(async () => (await page.locator(RUN).count()) < before, "leftover run deleted");
  }
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");

  await form.getByPlaceholder("Friday night run").fill("e2e-runs");
  const location = form.getByPlaceholder("Lyria");
  await location.click();
  await location.fill("Lyria");
  await page.locator(".material-selector-option", { hasText: "Lyria" }).first().click();
  await form.getByPlaceholder("Friday night run").click();

  const blocks = form.getByTestId("run-material");
  await pickMaterial(blocks.nth(0), "Savrilium");
  const quantLots = blocks.nth(0).getByTestId("run-lot");
  await setLot(quantLots.nth(0), { form: "Unrefined", quality: 710, quantity: 12.5 });
  assert(
    (await form.getByTestId("entry-state").getByRole("radio", { name: "Unrefined" }).getAttribute("aria-checked")) === "true",
    "Entry state toggle should show Unrefined",
  );
  await blocks.nth(0).getByRole("button", { name: "+ Add quality" }).click();
  await setLot(quantLots.nth(1), { quality: 880, quantity: 4 });
  assert((await quantLots.count()) === 2, "Savrilium should have two lots");

  await form.getByRole("button", { name: "+ Add material" }).click();
  assert((await blocks.count()) === 2, "Second material block missing");
  await pickMaterial(blocks.nth(1), "Tungsten");
  await setLot(blocks.nth(1).getByTestId("run-lot").first(), {
    quality: 1000,
    quantity: 5,
  });
  const summary = await form.getByTestId("run-summary").innerText();
  assert(/2 materials/.test(summary) && /3 lots/.test(summary), `Bad summary: ${summary}`);
  assert(/21\.5 SCU/.test(summary), `Summary should total 21.5 SCU: ${summary}`);
  assert(
    (await quantLots.nth(1).getByTestId("live-band").innerText()).trim() !== "",
    "Live band should show for a quality",
  );

  await form.getByRole("button", { name: "Add entry" }).click();
  await page.getByText(/Entry added \(3 lots\)/).waitFor({ timeout: 15_000 });
  assert((await blocks.count()) === 2, "Materials stay in the form for the next entry");
  assert(
    (await blocks.nth(0).getByTestId("run-lot").count()) === 1 &&
      (await blocks.nth(0).getByTestId("lot-quantity").inputValue()) === "",
    "Lots should be cleared after adding",
  );

  await page.getByRole("tab", { name: "View entry list" }).click();
  const runs = page.locator(RUN);
  await runs.first().waitFor({ timeout: 15_000 });
  assert((await runs.count()) === 1, "One entry (run) expected");
  assert((await runs.first().getByTestId("entry-lot").count()) === 3, "Three lots expected");
  assert(
    (await runs.first().innerText()).includes("e2e-runs"),
    "Run card should show the session name",
  );

  let savri = await lotSummary("Savrilium");
  assert(
    savri.length === 2 && savri.every((lot) => lot.form === "raw"),
    `Savrilium lots should be unrefined: ${JSON.stringify(savri)}`,
  );
  assert(savri[0].quality === 880, "Lots should list highest quality first");

  await page.getByTestId("unrefined-only").click();
  assert(
    (await page.locator(LOT).count()) === 3,
    "Unrefined only should keep all three unrefined lots (the whole entry is unrefined)",
  );
  await page.getByTestId("unrefined-only").click();

  // Partial refine of the 880 lot at ARC-L2 with Cormack, then undo.
  const lot880 = page.locator(`${LOT}[data-quality='880']`);
  await lot880.getByTestId("refine-lot").click();
  const dialog = page.getByTestId("refine-dialog");
  await dialog.waitFor();
  const refinerySelect = dialog.getByTestId("refine-refinery");
  if (await dialog.getByTestId("refine-clear-base").count()) {
    await dialog.getByTestId("refine-clear-base").click();
    await until(
      async () => /not set/.test(await dialog.getByTestId("refine-base-hint").innerText()),
      "clear a base left by an earlier run",
    );
  }
  const defaultText = await refinerySelect.locator("option").first().innerText();
  assert(
    /Default: Levski/.test(defaultText) && /no base location set/.test(defaultText),
    `Lyria has no refinery and no base is set, so Levski is the default: ${defaultText}`,
  );
  assert(
    (await dialog.getByTestId("refine-method").locator("option").count()) === 9,
    "Nine refining methods expected",
  );
  assert(/not verified/i.test(await dialog.getByTestId("refine-preview").innerText()), "Preview should flag unverified data");
  await dialog.getByTestId("refine-amount").fill("2");
  await dialog.getByTestId("refine-method").selectOption("cormack");
  await refinerySelect.selectOption("ARC-L2 Lively Pathway Station");
  await dialog.getByTestId("refine-set-base").click();
  await until(
    async () => /Org base location: ARC-L2/.test(await dialog.getByTestId("refine-base-hint").innerText()),
    "org base set to ARC-L2",
  );
  await until(
    async () => /0\.63 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "preview should show 2 x 31.5% = 0.63 SCU",
  );
  assert(
    /31\.5%/.test(await dialog.getByTestId("refine-preview").innerText()),
    "Preview should show the yield",
  );
  await dialog.getByTestId("refine-confirm").click();
  await page
    .getByTestId("refine-notice")
    .getByText(/Refined 2 SCU of Savrilium into 0\.63 SCU at ARC-L2 Lively Pathway Station \(Cormack Method\)/)
    .waitFor({ timeout: 15_000 });
  await until(async () => (await page.locator(LOT).count()) === 4, "4 lots");
  savri = await lotSummary("Savrilium");
  const raw880 = savri.find((lot) => lot.form === "raw" && lot.quality === 880);
  const refined880 = savri.find((lot) => lot.form === "refined" && lot.quality === 880);
  assert(raw880?.qty === 2 && refined880?.qty === 0.63, `Partial refine wrong: ${JSON.stringify(savri)}`);
  const meta = await page.locator(`${LOT}[data-form=refined][data-quality='880']`).getByTestId("refine-meta").innerText();
  assert(/ARC-L2 Lively Pathway Station · Cormack Method, 31\.5% yield/.test(meta), `Refined lot should record where and how: ${meta}`);

  await page.getByTestId("refine-undo").click();
  await until(async () => (await page.locator(LOT).count()) === 3, "3 lots");
  savri = await lotSummary("Savrilium");
  assert(
    savri.length === 2 && savri.find((lot) => lot.quality === 880)?.qty === 4,
    `Undo should restore the 4 SCU lot: ${JSON.stringify(savri)}`,
  );

  // Whole 710 lot: the org base (ARC-L2) is now the default refinery; Gaskin gives 12.5 x 38.25% = 4.78.
  const lot710 = page.locator(`${LOT}[data-quality='710']`);
  await lot710.getByTestId("refine-lot").click();
  await dialog.waitFor();
  await dialog.locator("#refine-amount").fill("12.5");
  const baseDefault = await refinerySelect.locator("option").first().innerText();
  assert(
    /Default: ARC-L2 Lively Pathway Station/.test(baseDefault) && /org base/.test(baseDefault),
    `The org base should be the default refinery: ${baseDefault}`,
  );
  await dialog.getByTestId("refine-method").selectOption("gaskin");
  await until(
    async () => /4\.78 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "preview should show 4.78 SCU",
  );
  await dialog.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/Refined 12\.5 SCU of Savrilium into 4\.78 SCU/).waitFor({ timeout: 15_000 });
  await until(
    async () => (await page.locator(`${LOT}[data-quality='710']`).getAttribute("data-form")) === "refined",
    "710 lot refined",
  );

  // Storage stays consistent: 4 unrefined (880) and 4.78 refined (710).
  await page.goto(`${base}/#storage/Savrilium`, { waitUntil: "networkidle" });
  const detail = page.getByTestId("storage-detail");
  await detail.waitFor({ timeout: 15_000 });
  const rowText = (await page.locator("#storage .storage-row", { hasText: "Savrilium" }).allInnerTexts()).join(" ").replace(/\s+/g, " ");
  assert(/\b4\b/.test(rowText) && /4\.78/.test(rowText), `Storage row should split 4 / 4.78: ${rowText}`);
  assert(/880/.test(rowText), `Highest quality should be 880: ${rowText}`);
  const detailText = await detail.innerText();
  assert(/entries \(2\)/i.test(detailText), `Detail should list 2 lots: ${detailText}`);
  assert(
    (await detail.getByTestId("refine-lot").count()) === 1,
    "Storage detail should offer Refine on the one unrefined lot",
  );
  assert(
    /ARC-L2 Lively Pathway Station · Gaskin Process/.test(await detail.getByTestId("refine-meta").first().innerText()),
    "Storage detail should show where the refined lot was refined",
  );

  const dock = page.getByTestId("stock-lists");
  const dockCell = (mode, name) =>
    dock.locator(".stock-cell", { has: page.locator(`a[aria-label^="${name}"]`) });
  const dockRead = async (mode, name) => {
    await dock.getByTestId("stock-mode").getByRole("button", { name: mode, exact: true }).click();
    const cell = dockCell(mode, name);
    if ((await cell.count()) === 0) return null;
    return (await cell.first().innerText()).replace(/\s+/g, " ");
  };
  let dockText = await dockRead("Unrefined", "Savrilium");
  assert(dockText && /880Q/.test(dockText) && /\b4 SCU/.test(dockText), `Dock unrefined should be 4 SCU at 880Q: ${dockText}`);
  dockText = await dockRead("Refined", "Savrilium");
  assert(dockText && /710Q/.test(dockText) && /4\.78 SCU/.test(dockText), `Dock refined should be 4.78 SCU at 710Q: ${dockText}`);

  // Refine from the storage detail, whole lot, with the remembered method (Gaskin): 4 x 38.25% = 1.53.
  await detail.getByTestId("refine-lot").click();
  await dialog.waitFor();
  await until(
    async () => /1\.53 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "preview should show 1.53 SCU",
  );
  await dialog.getByTestId("refine-confirm").click();
  await detail.getByTestId("refine-notice").waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () => !document.querySelector("[data-testid=storage-detail] [data-testid=refine-lot]"),
  );
  const after = (await page.locator("#storage .storage-row", { hasText: "Savrilium" }).allInnerTexts()).join(" ").replace(/\s+/g, " ");
  assert(/4\.78/.test(after) && /1\.53/.test(after) && !/RAW/i.test(after), `4.78 + 1.53 SCU should now both be refined: ${after}`);

  // Dock shows no unrefined Savrilium any more.
  dockText = await dockRead("Unrefined", "Savrilium");
  assert(
    dockText === null || /–\s*0 SCU/.test(dockText),
    `Dock still lists unrefined Savrilium: ${dockText}`,
  );
  dockText = await dockRead("Refined", "Savrilium");
  assert(dockText && /880Q/.test(dockText) && /1\.53 SCU/.test(dockText), `Dock refined should lead with the 1.53 SCU lot at 880Q: ${dockText}`);

  // Edit the run: move it to MIC-L1 (a refinery), add a refined quality and two unrefined Iron lots.
  await page.goto(`${base}/#entry-list`, { waitUntil: "networkidle" });
  await page.locator(RUN).first().getByTestId("entry-edit").click();
  const edit = page.getByTestId("entry-edit-dialog").locator("form");
  const editLocation = edit.getByPlaceholder("Lyria");
  await editLocation.click();
  await editLocation.fill("MIC-L1");
  await edit.locator(".material-selector-option", { hasText: "MIC-L1 Shallow Frontier" }).first().click();
  await edit.getByRole("button", { name: "Remove Tungsten" }).click();
  await edit.getByRole("button", { name: "+ Add material" }).click();
  const editBlocks = edit.getByTestId("run-material");
  const ironBlock = editBlocks.last();
  await pickMaterial(ironBlock, "Iron");
  await setLot(ironBlock.getByTestId("run-lot").first(), { quality: 500, quantity: 10 });
  await ironBlock.getByRole("button", { name: "+ Add quality" }).click();
  await setLot(ironBlock.getByTestId("run-lot").last(), { quality: 900, quantity: 5 });
  await edit.getByRole("button", { name: "Save changes" }).click();
  await until(async () => (await page.locator(LOT).count()) === 4, "4 lots");

  // Iron at the lot's own refinery (MIC-L1, no Iron bonus) versus Levski (+8%).
  const ironLot = page.locator(`${LOT}[data-quality='500'][data-form=raw]`);
  await ironLot.getByTestId("refine-lot").click();
  await dialog.waitFor();
  await dialog.locator("#refine-amount").fill("10");
  const storageDefault = await refinerySelect.locator("option").first().innerText();
  assert(
    /Default: MIC-L1 Shallow Frontier Station/.test(storageDefault) && /lot's location has a refinery/.test(storageDefault),
    `A lot at a refinery should default to it: ${storageDefault}`,
  );
  await dialog.getByTestId("refine-method").selectOption("dinyx");
  await until(
    async () => /4\.50 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "MIC-L1 has no Iron bonus: 10 x 45% = 4.5",
  );
  await refinerySelect.selectOption("Levski");
  await until(
    async () => /4\.86 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "Levski +8% Iron bonus: 10 x 48.6% = 4.86",
  );
  assert(/\+ 8% station bonus/.test(await dialog.getByTestId("refine-preview").innerText()), "Preview should name the station bonus");
  // UEX lists negative bonuses too: HUR-L1 Iron -5%, Kazen 31.5% -> 29.925%, 10 SCU -> 2.99.
  await refinerySelect.selectOption("HUR-L1 Green Glade Station");
  await dialog.getByTestId("refine-method").selectOption("kazen");
  await until(
    async () => /2\.99 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "HUR-L1 -5% Iron bonus: 10 x 29.925% = 2.99",
  );
  assert(/− 5% station bonus/.test(await dialog.getByTestId("refine-preview").innerText()), "Preview should show the negative bonus");
  await dialog.getByTestId("refine-method").selectOption("dinyx");
  await refinerySelect.selectOption("Levski");
  await until(
    async () => /4\.86 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "back to Levski: 4.86",
  );
  assert(/value/.test(await dialog.getByTestId("refine-preview").innerText()), "Preview should show a value or say it is unknown");
  // The suggested amount can be edited before saving: 4.7 instead of 4.86.
  const outputInput = dialog.getByTestId("refine-output-input");
  assert((await outputInput.inputValue()) === "4.86", "The result field should start at the suggestion");
  await outputInput.fill("99");
  assert(await dialog.getByTestId("refine-confirm").isDisabled(), "More refined than put in must be rejected");
  await outputInput.fill("4.7");
  await until(
    async () => /4\.70 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "typed result is used",
  );
  assert(/adjusted; suggested 48\.6%/.test(await dialog.getByTestId("refine-preview").innerText()), "Preview should show the adjusted yield");
  await dialog.getByTestId("refine-output-reset").click();
  assert((await outputInput.inputValue()) === "4.86", "Use suggested should restore 4.86");
  await outputInput.fill("4.7");
  await dialog.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/Refined 10 SCU of Iron into 4\.7 SCU at Levski.*47% yield \(amount adjusted\)/).waitFor({ timeout: 15_000 });
  await until(
    async () =>
      (await lotSummary("Iron")).some(
        (lot) => lot.form === "refined" && lot.quality === 500 && lot.qty === 4.7,
      ),
    "Iron should be 4.7 SCU refined",
  );
  assert(
    /Levski · Dinyx Solventation, 47% yield/.test(
      await page.locator(`${LOT}[data-form=refined][data-quality='500']`).getByTestId("refine-meta").last().innerText(),
    ),
    "The stored yield should be the one actually achieved",
  );
  await page.getByTestId("refine-undo").click();
  await until(
    async () => (await lotSummary("Iron")).some((lot) => lot.form === "raw" && lot.quality === 500 && lot.qty === 10),
    "undo restores the 10 SCU unrefined Iron lot",
  );

  // Refine all: two lots, one refinery and method (MIC-L1, Dinyx): 4.5 + 2.25 = 6.75 SCU.
  await page.locator(RUN).first().getByTestId("refine-all").click();
  await dialog.waitFor();
  assert((await dialog.getByTestId("refine-lot-list").locator("li").count()) === 2, "Refine all should list both Iron lots");
  await until(
    async () => /6\.75 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "preview should show 6.75 SCU for both lots",
  );
  // Edit one lot's result: 10 SCU -> 4 instead of 4.5, so the total is 4 + 2.25 = 6.25.
  const lotOutputs = dialog.getByTestId("refine-lot-output");
  assert((await lotOutputs.count()) === 2, "Each lot should have an editable result");
  const values = [await lotOutputs.nth(0).inputValue(), await lotOutputs.nth(1).inputValue()];
  await lotOutputs.nth(values.indexOf("4.50")).fill("4");
  await until(
    async () => /6\.25 SCU refined/.test(await dialog.getByTestId("refine-output").innerText()),
    "edited lot result changes the total to 6.25",
  );
  await dialog.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/Refined 15 SCU across 2 lots into 6\.25 SCU at MIC-L1 Shallow Frontier Station \(Dinyx Solventation\) \(amount adjusted\)/).waitFor({ timeout: 15_000 });
  await until(async () => (await page.locator(`${LOT}[data-form=raw]`).count()) === 0, "nothing left unrefined");
  await page.getByTestId("refine-undo").click();
  await until(async () => (await page.locator(`${LOT}[data-form=raw]`).count()) === 2, "undo puts both Iron lots back");
  const ironBack = await lotSummary("Iron");
  assert(
    ironBack.length === 2 && ironBack.every((lot) => lot.form === "raw") && ironBack[0].qty + ironBack[1].qty === 15,
    `Undo should restore both Iron lots: ${JSON.stringify(ironBack)}`,
  );

  // The org base can be cleared again.
  await ironLot.getByTestId("refine-lot").click();
  await dialog.waitFor();
  await dialog.locator("#refine-amount").fill("10");
  await dialog.getByTestId("refine-clear-base").click();
  await until(
    async () => /not set/.test(await dialog.getByTestId("refine-base-hint").innerText()),
    "org base cleared",
  );
  await dialog.getByTestId("refine-cancel").click();

  // Delete the run.
  await page.locator(RUN).first().getByTestId("entry-delete").click();
  const deleteDialog = page.getByTestId("entry-delete-dialog");
  await deleteDialog.waitFor();
  assert(/e2e-runs/i.test(await deleteDialog.innerText()), "Delete confirm should show the entry name");
  await deleteDialog.getByTestId("entry-delete-confirm").click();
  await until(async () => (await page.locator(RUN).count()) === 0, "run deleted");

  console.log("e2e-runs passed");
} catch (error) {
  await page.screenshot({ path: "/tmp/e2e-runs-failure.png", fullPage: true }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
