import { chromium } from "playwright";

import { closeMenu, toggleSub } from "./storage-helpers.mjs";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3201/sc-org-tools";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const names = async () =>
  (await page.locator(".storage-row .storage-link").allInnerTexts()).map((t) => t.trim());

try {
  await page.goto(`${base}/`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Storage", exact: true }).click();
  await page.waitForURL(/\/storage\/?$/);
  await page.getByTestId("items-table").waitFor();
  await toggleSub(page, "Materials");
  await closeMenu(page);
  await page.getByTestId("storage-table").waitFor();

  assert(/Org storage/.test(await page.locator("h1").innerText()), "Storage page heading missing");
  assert((await page.locator("nav[aria-label=Primary] a.active").innerText()).trim() === "Storage", "Storage nav link not active");

  const all = await names();
  assert(all.length >= 40, `Storage page should list every material, got ${all.length}`);
  assert(all.includes("Aphorite"), "Empty gems should be listed");
  assert(all.includes("Pressurized Ice"), "Blueprint-only ingredients should be listed");
  const emptyRows = await page.locator(".storage-row[data-empty]").count();
  assert(emptyRows > 0 && emptyRows < all.length, `Expected a mix of empty and stocked rows, got ${emptyRows}/${all.length}`);
  assert(/Empty \(\d+\)/.test(await page.getByRole("button", { name: /^Empty \(/ }).innerText()), "Empty toggle missing");

  await page.getByRole("button", { name: /^Empty \(/ }).click();
  const stockedOnly = await names();
  assert(stockedOnly.length === all.length - emptyRows, "Empty toggle should hide empty rows");
  await page.getByRole("button", { name: /^Empty \(/ }).click();

  const search = page.getByTestId("storage-search");
  await search.fill("gems");
  const gems = await names();
  assert(gems.length > 0 && gems.length < all.length && gems.includes("Aphorite"), `Search should filter by kind: ${gems}`);
  await search.fill("");

  await page.locator(".storage-row", { hasText: "Aphorite" }).locator(".storage-link").click();
  await page.getByTestId("storage-detail").waitFor();
  assert(/^#storage\/Aphorite/.test(new URL(page.url()).hash), "Row click should open detail via hash");
  assert((await page.getByTestId("storage-detail").innerText()).includes("In storage"), "Detail for an empty material should render");
  await page.keyboard.press("Escape");

  assert(errors.length === 0, `Page errors: ${errors.join(" | ")}`);
  console.log("e2e-storage-page: ok");
} finally {
  await browser.close();
}
