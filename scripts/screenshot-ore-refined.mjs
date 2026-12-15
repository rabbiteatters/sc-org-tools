import { chromium } from "playwright";
import { mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const outDir = path.resolve("media");
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});
await page.goto(base, { waitUntil: "networkidle", timeout: 120_000 });
await page.waitForSelector(".form-filter-btn", { timeout: 30_000 });
// Open material selector so Ore/Refined filters are visible
await page.click("#add-entry .material-selector-control input >> nth=0");
await page.waitForSelector(".material-selector-menu", { timeout: 10_000 });
const shot = path.join(outDir, "ore-refined-split.png");
await page.screenshot({ path: shot, fullPage: false });
await browser.close();
console.log(`wrote ${shot}`);
