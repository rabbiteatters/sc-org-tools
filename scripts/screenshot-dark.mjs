import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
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
await page.screenshot({
  path: path.join(outDir, "mining-dark.png"),
  fullPage: false,
});
await page.goto(`${base}/craft`, { waitUntil: "networkidle", timeout: 180_000 });
await page.screenshot({
  path: path.join(outDir, "craft-dark.png"),
  fullPage: false,
});
await browser.close();
console.log("wrote media/mining-dark.png and media/craft-dark.png");
