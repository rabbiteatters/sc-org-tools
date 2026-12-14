import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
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
  await lot.getByRole("radio", { name: form, exact: true }).click();
  await lot.getByTestId("lot-quality").fill(String(quality));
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
  await blocks.nth(0).getByRole("button", { name: "+ Add quality" }).click();
  await setLot(quantLots.nth(1), { form: "Unrefined", quality: 880, quantity: 4 });
  assert((await quantLots.count()) === 2, "Savrilium should have two lots");

  await form.getByRole("button", { name: "+ Add material" }).click();
  assert((await blocks.count()) === 2, "Second material block missing");
  await pickMaterial(blocks.nth(1), "Tungsten");
  await setLot(blocks.nth(1).getByTestId("run-lot").first(), {
    form: "Refined",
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
    (await runs.first().locator("h3").innerText()).includes("e2e-runs"),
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
    (await page.locator(LOT).count()) === 2,
    "Unrefined only should leave the two Savrilium lots",
  );
  await page.getByTestId("unrefined-only").click();

  // Partial refine of the 880 lot, then undo.
  const lot880 = page.locator(`${LOT}[data-quality='880']`);
  await lot880.getByTestId("refine-part").click();
  await lot880.getByTestId("refine-amount").fill("1.5");
  await page.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").getByText(/Refined 1\.5 SCU/).waitFor({ timeout: 15_000 });
  await until(async () => (await page.locator(LOT).count()) === 4, "4 lots");
  savri = await lotSummary("Savrilium");
  const raw880 = savri.find((lot) => lot.form === "raw" && lot.quality === 880);
  const refined880 = savri.find((lot) => lot.form === "refined" && lot.quality === 880);
  assert(raw880?.qty === 2.5 && refined880?.qty === 1.5, `Partial refine wrong: ${JSON.stringify(savri)}`);

  await page.getByTestId("refine-undo").click();
  await until(async () => (await page.locator(LOT).count()) === 3, "3 lots");
  savri = await lotSummary("Savrilium");
  assert(
    savri.length === 2 && savri.find((lot) => lot.quality === 880)?.qty === 4,
    `Undo should restore the 4 SCU lot: ${JSON.stringify(savri)}`,
  );

  // Refine the whole 710 lot.
  const lot710 = page.locator(`${LOT}[data-quality='710']`);
  await lot710.getByTestId("refine-lot").click();
  await page.getByTestId("refine-notice").getByText(/Refined 12\.5 SCU/).waitFor({ timeout: 15_000 });
  await until(
    async () => (await page.locator(`${LOT}[data-quality='710']`).getAttribute("data-form")) === "refined",
    "710 lot refined",
  );

  // Storage stays consistent: 4 unrefined (880) and 12.5 refined (710).
  await page.goto(`${base}/#storage/Savrilium`, { waitUntil: "networkidle" });
  const detail = page.getByTestId("storage-detail");
  await detail.waitFor({ timeout: 15_000 });
  const row = page.locator("#storage .storage-row", { hasText: "Savrilium" }).first();
  const rowText = (await row.innerText()).replace(/\s+/g, " ");
  assert(/\b4\b/.test(rowText) && /12\.5/.test(rowText), `Storage row should split 4 / 12.5: ${rowText}`);
  assert(/880/.test(rowText), `Highest quality should be 880: ${rowText}`);
  const detailText = await detail.innerText();
  assert(/entries \(2\)/i.test(detailText), `Detail should list 2 lots: ${detailText}`);
  assert(
    (await detail.getByTestId("refine-lot").count()) === 1,
    "Storage detail should offer Refine on the one unrefined lot",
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
  assert(dockText && /710Q/.test(dockText) && /12\.50 SCU/.test(dockText), `Dock refined should be 12.5 SCU at 710Q: ${dockText}`);

  // Refine from the storage detail, whole lot.
  await detail.getByTestId("refine-lot").click();
  await detail.getByTestId("refine-notice").waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () => !document.querySelector("[data-testid=storage-detail] [data-testid=refine-lot]"),
  );
  const after = (await page.locator("#storage .storage-row", { hasText: "Savrilium" }).first().innerText()).replace(/\s+/g, " ");
  assert(/16\.5/.test(after), `All 16.5 SCU should now be refined: ${after}`);

  // Dock shows no unrefined Savrilium any more.
  dockText = await dockRead("Unrefined", "Savrilium");
  assert(
    dockText === null || /–\s*0 SCU/.test(dockText),
    `Dock still lists unrefined Savrilium: ${dockText}`,
  );
  dockText = await dockRead("Refined", "Savrilium");
  assert(dockText && /880Q/.test(dockText) && /\b4 SCU/.test(dockText), `Dock refined should lead with the 4 SCU lot at 880Q: ${dockText}`);

  // Edit the run: change a quantity and add a lot.
  await page.goto(`${base}/#entry-list`, { waitUntil: "networkidle" });
  await page.locator(RUN).first().getByRole("button", { name: "Edit" }).click();
  const edit = page.locator("#entry-list form");
  await edit.getByTestId("run-material").first().getByRole("button", { name: "+ Add quality" }).click();
  const newLot = edit.getByTestId("run-material").first().getByTestId("run-lot").last();
  await setLot(newLot, { form: "Refined", quality: 500, quantity: 2 });
  await edit.getByRole("button", { name: "Save changes" }).click();
  await until(async () => (await page.locator(LOT).count()) === 4, "4 lots");

  // Delete the run.
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(RUN).first().getByRole("button", { name: "Delete" }).click();
  await until(async () => (await page.locator(RUN).count()) === 0, "run deleted");

  console.log("e2e-runs passed");
} catch (error) {
  await page.screenshot({ path: "/tmp/e2e-runs-failure.png", fullPage: true }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
