import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

async function logHaul(material, quantity) {
  await page.goto(base, { waitUntil: "networkidle" });
  const form = page.locator("#add-run form");
  await form.getByPlaceholder("Search Quantainium").fill(material);
  await form.getByTestId("lot-quantity").first().fill(String(quantity));
  await form.getByTestId("lot-quality").first().fill("800");
  await form.getByRole("button", { name: "Add mining run" }).click();
  await page
    .locator("#runs")
    .getByRole("heading", { name: material })
    .first()
    .waitFor({ timeout: 15000 });
}

try {
  const suffix = Date.now().toString().slice(-5);
  const aluminum = `Aluminum-E2E-${suffix}`;
  const copper = `Copper-E2E-${suffix}`;
  const titanium = `Titanium-E2E-${suffix}`;

  // Create a custom blueprint so we control exact material names
  await page.goto(`${base}/craft`, { waitUntil: "networkidle" });
  const editor = page.locator(".blueprint-editor form");
  await editor.locator('input[name="name"]').fill(`E2E Comp ${suffix}`);
  await editor.locator('select[name="kind"]').selectOption("blueprint");
  const rows = editor.locator(".material-row");
  await rows.nth(0).locator("input").nth(0).fill(aluminum);
  await rows.nth(0).locator("input").nth(1).fill("20");
  await rows.nth(1).locator("input").nth(0).fill(copper);
  await rows.nth(1).locator("input").nth(1).fill("12");
  await editor.getByRole("button", { name: "Add material row" }).click();
  await rows.nth(2).locator("input").nth(0).fill(titanium);
  await rows.nth(2).locator("input").nth(1).fill("8");
  await editor.getByRole("button", { name: "Add blueprint / mission" }).click();
  await page
    .locator(".blueprint-editor .summary-name", { hasText: `E2E Comp ${suffix}` })
    .waitFor({ timeout: 15000 });

  await logHaul(aluminum, 25);
  await logHaul(copper, 15);
  await logHaul(titanium, 10);

  await page.goto(`${base}/craft`, { waitUntil: "networkidle" });
  const option = page.locator("select option", {
    hasText: `E2E Comp ${suffix}`,
  });
  const blueprintValue = await option.getAttribute("value");
  if (!blueprintValue) throw new Error("Custom blueprint option missing");
  await page.locator("select").first().selectOption(blueprintValue);
  await page.locator('input[type="number"]').first().fill("1");

  const mark = page.getByRole("button", { name: "Mark crafted / complete" });
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Mark crafted"),
    );
    return btn && !btn.disabled;
  });
  await mark.click();

  await page
    .locator(".entry-list")
    .getByRole("heading", { name: `E2E Comp ${suffix}` })
    .first()
    .waitFor({ timeout: 15000 });

  const inv = await page.locator("#inventory").innerText();
  if (
    !inv.includes(aluminum) ||
    !inv.includes("available 5") ||
    !inv.includes("used in crafts 20")
  ) {
    throw new Error(`Inventory deduct failed.\n${inv}`);
  }
  if (
    !inv.includes(copper) ||
    !inv.includes("available 3") ||
    !inv.includes("used in crafts 12")
  ) {
    throw new Error(`Copper deduct failed.\n${inv}`);
  }

  console.log(
    JSON.stringify({
      ok: true,
      step: "craft-deduct",
      blueprint: `E2E Comp ${suffix}`,
    }),
  );
} finally {
  await browser.close();
}
