/**
 * Screenshots every page at desktop and mobile widths and reports horizontal
 * overflow. Usage: BASE_URL=http://127.0.0.1:3201/sc-org-tools OUT=<dir> PREFIX=before node scripts/screenshot-pages.mjs
 * Optional: THEMES=dark,light  (default dark)
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { appBase, siteBase } from "./app-base.mjs";
const site = siteBase("http://127.0.0.1:3201/sc-org-tools");
const base = appBase("http://127.0.0.1:3201/sc-org-tools");


const out = path.resolve(process.env.OUT ?? "shots");
const prefix = process.env.PREFIX ?? "page";
const themes = (process.env.THEMES ?? "dark").split(",");
const pages = [
  ["mining", "/"],
  ["mining-add", "/#add-entry"],
  ["mining-storage", "/#storage"],
  ["craft", "/craft"],
  ["catalog", "/catalog"],
  ["rep", "/rep"],
];
const sizes = [
  ["desktop", { width: 1680, height: 1000 }],
  ["mobile", { width: 390, height: 844 }],
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const problems = [];
for (const theme of themes) {
  for (const [sizeName, viewport] of sizes) {
    const context = await browser.newContext({ viewport, colorScheme: theme });
    await context.addInitScript((t) => {
      try { localStorage.setItem("sc-org-theme", t); } catch {}
    }, theme);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [name, route] of pages) {
      await page.goto(`${base}${route.startsWith("/#") || route === "/" ? route : route + "/"}`, {
        waitUntil: "networkidle",
        timeout: 120_000,
      });
      await page.waitForTimeout(600);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (overflow > 1) problems.push(`${name} ${sizeName} ${theme}: overflow ${overflow}px`);
      await page.screenshot({
        path: path.join(out, `${prefix}-${name}-${sizeName}${theme === "dark" ? "" : "-" + theme}.png`),
        fullPage: true,
      });
    }
    if (errors.length) problems.push(`${sizeName} ${theme}: page errors ${errors.join(" | ")}`);
    await context.close();
  }
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "no overflow, no page errors");