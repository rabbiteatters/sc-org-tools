import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const out = process.env.OUT_DIR ?? "/opt/cursor/artifacts";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 1100 },
  colorScheme: "dark",
});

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

try {
  await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  await form.getByPlaceholder("Friday night run").fill("Halo night run");
  const blocks = form.getByTestId("run-material");
  await pickMaterial(blocks.nth(0), "Quantainium");
  const lots = blocks.nth(0).getByTestId("run-lot");
  await setLot(lots.nth(0), { form: "Unrefined", quality: 710, quantity: 12.5 });
  await blocks.nth(0).getByRole("button", { name: "+ Add quality" }).click();
  await setLot(lots.nth(1), { quality: 880, quantity: 4 });
  await blocks.nth(0).getByRole("button", { name: "+ Add quality" }).click();
  await setLot(lots.nth(2), { quality: 520, quantity: 3 });
  await form.getByRole("button", { name: "+ Add material" }).click();
  await pickMaterial(blocks.nth(1), "Aluminum");
  await setLot(blocks.nth(1).getByTestId("run-lot").first(), { quality: 640, quantity: 20 });
  await page.locator("#add-entry").screenshot({ path: `${out}/runs-add-form-dark.png` });
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.getByText(/Entry added/).waitFor();

  await page.getByRole("tab", { name: "View entry list" }).click();
  await page.locator("#entry-list [data-testid=entry-run]").first().waitFor();
  await page.locator("#entry-list [data-testid=entry-lot][data-quality='880'] [data-testid=refine-lot]").first().click();
  await page.getByTestId("refine-amount").fill("1.5");
  await page.getByTestId("refine-method").selectOption("gaskin");
  await page.getByTestId("refine-refinery").selectOption("Levski");
  await page.waitForTimeout(300);
  await page.getByTestId("refine-dialog").screenshot({ path: `${out}/runs-refine-dialog-dark.png` });
  await page.getByTestId("refine-confirm").click();
  await page.getByTestId("refine-notice").waitFor();
  await page.waitForTimeout(600);
  await page.locator("#entry-list").screenshot({ path: `${out}/runs-entry-list-dark.png` });

  await page.goto(`${base}/#storage/Quantainium`, { waitUntil: "networkidle" });
  await page.getByTestId("storage-detail").waitFor();
  await page.waitForTimeout(400);
  await page.getByTestId("storage-detail").screenshot({ path: `${out}/runs-storage-detail-dark.png` });
  console.log("screenshots saved");
} finally {
  await browser.close();
}
