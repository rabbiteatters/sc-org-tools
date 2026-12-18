import { chromium } from "playwright";

import { closeMenu, setShowEmpty, toggleSub } from "./storage-helpers.mjs";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3201/sc-org-tools");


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

  const stockedOnly = await names();
  assert(stockedOnly.length > 0 && stockedOnly.length < 40, `Only stocked materials should be listed by default, got ${stockedOnly.length}`);
  assert((await page.locator(".storage-row[data-empty]").count()) === 0, "No empty rows by default");
  assert(!stockedOnly.includes("Aphorite") && !stockedOnly.includes("Pressurized Ice"), "Empty materials should be hidden by default");
  assert(!(await page.getByRole("button", { name: /^Empty \(|^Used up \(/ }).count()), "The panel should not offer its own empty toggle");

  await setShowEmpty(page, true);
  const all = await names();
  assert(all.length >= 40, `Show empty should list every material, got ${all.length}`);
  assert(all.includes("Aphorite"), "Empty gems should be listed once empties are shown");
  assert(all.includes("Pressurized Ice"), "Blueprint-only ingredients should be listed once empties are shown");
  const emptyRows = await page.locator(".storage-row[data-empty]").count();
  assert(emptyRows > 0 && all.length - emptyRows === stockedOnly.length, `Stocked rows ${all.length - emptyRows} should equal the default list ${stockedOnly.length}`);
  await setShowEmpty(page, false);
  assert((await names()).length === stockedOnly.length, "Hiding empties should restore the stocked list");
  await setShowEmpty(page, true);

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
