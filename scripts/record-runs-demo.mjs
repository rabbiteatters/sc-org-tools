import { chromium } from "playwright";
import { mkdirSync, copyFileSync } from "node:fs";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:4173/sc-org-tools");


const dir = "/tmp/runs-video";
mkdirSync(dir, { recursive: true });
const size = { width: 1280, height: 900 };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: size,
  colorScheme: "dark",
  recordVideo: { dir, size },
});
await context.addInitScript(() => {
  window.addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText =
      "position:fixed;z-index:2147483647;width:18px;height:18px;border-radius:50%;background:rgba(255,80,80,.75);border:2px solid #fff;pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px";
    document.body.appendChild(dot);
    document.addEventListener("mousemove", (e) => {
      dot.style.left = e.clientX + "px";
      dot.style.top = e.clientY + "px";
    }, true);
  });
});
const page = await context.newPage();
const pause = (ms = 700) => page.waitForTimeout(ms);
async function click(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await pause(250);
  await locator.click();
  await pause(450);
}
async function pickMaterial(block, name) {
  const input = block.locator(".material-selector-control input").first();
  await click(input);
  await input.fill(name);
  await click(page.locator(".material-selector-option", { hasText: name }).first());
}
async function setLot(lot, { form, quality, quantity }) {
  if (form) {
    await click(
      lot
        .locator("xpath=ancestor::form")
        .getByTestId("entry-state")
        .getByRole("radio", { name: form, exact: true }),
    );
  }
  await lot.getByTestId("lot-quality").fill(String(quality));
  await lot.getByTestId("lot-quality").press("Escape");
  await lot.getByTestId("lot-quantity").fill(String(quantity));
  await pause(400);
}

try {
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await click(page.getByRole("tab", { name: "Add entry", exact: true }));
  const form = page.locator("#add-entry form");
  await form.getByPlaceholder("Friday night run").fill("Demo run");
  const blocks = form.getByTestId("run-material");
  await pickMaterial(blocks.nth(0), "Savrilium");
  const lots = blocks.nth(0).getByTestId("run-lot");
  await setLot(lots.nth(0), { form: "Unrefined", quality: 710, quantity: 12.5 });
  await click(blocks.nth(0).getByRole("button", { name: "+ Add quality" }));
  await setLot(lots.nth(1), { quality: 880, quantity: 4 });
  await click(form.getByRole("button", { name: "+ Add material" }));
  await pickMaterial(blocks.nth(1), "Tungsten");
  await setLot(blocks.nth(1).getByTestId("run-lot").first(), { quality: 640, quantity: 6 });
  await pause(800);
  await click(form.getByRole("button", { name: "Add entry" }));
  await page.getByText(/Entry added/).waitFor();
  await click(page.getByRole("tab", { name: "View entry list" }));
  await page.locator("#entry-list [data-testid=entry-run]").first().waitFor();
  await pause(900);
  await click(page.getByTestId("unrefined-only"));
  await pause(700);
  const lot = page.locator("#entry-list [data-testid=entry-lot][data-quality='880']").first();
  await click(lot.getByTestId("refine-lot"));
  await page.getByTestId("refine-amount").fill("1.5");
  await pause(700);
  await page.getByTestId("refine-method").selectOption("gaskin");
  await pause(700);
  await page.getByTestId("refine-refinery").selectOption("Levski");
  await pause(1500);
  await click(page.getByTestId("refine-confirm"));
  await page.getByTestId("refine-notice").waitFor();
  await pause(1200);
  await click(page.getByTestId("refine-undo"));
  await pause(1200);
  await click(page.locator("#entry-list [data-testid=entry-lot][data-quality='710'] [data-testid=refine-lot]").first());
  await pause(1500);
  await click(page.getByTestId("refine-confirm"));
  await page.getByTestId("refine-notice").waitFor();
  await pause(1800);
  const path = await page.video().path();
  await context.close();
  copyFileSync(path, "/opt/cursor/artifacts/multi-lot-entries-refine-undo-demo.webm");
  console.log("saved");
} finally {
  await browser.close();
}
