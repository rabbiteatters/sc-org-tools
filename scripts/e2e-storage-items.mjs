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

const pickMaterials = async () => {
  await toggleSub(page, "Materials");
  await closeMenu(page);
};
const search = page.getByTestId("storage-search");
const rowFor = (name) => page.locator("[data-testid=items-table] .storage-row", { hasText: name }).first();
const sharedOnly = () => page.getByRole("button", { name: "Shared only" });
const rowCount = () => page.locator("[data-testid=items-table] .storage-row").count();

try {
  await page.goto(`${base}/storage/`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByTestId("items-table").waitFor();

  assert((await page.getByRole("tab").count()) === 0, "Storage page should not have a tab row");
  assert(!/Shared \(\d+\)/.test(await page.locator("body").innerText()), "Shared (N) button should be gone");
  assert((await rowCount()) < 100, `Only items in storage should be listed by default, got ${await rowCount()}`);
  await search.fill("Venture Core");
  assert((await rowFor("Venture Core").count()) === 0, "Empty loot should be hidden by default");
  await search.fill("");
  await setShowEmpty(page, true);
  assert((await rowCount()) > 900, `Show empty should list materials, loot and crafted gear, got ${await rowCount()}`);

  await search.fill("Venture Core");
  assert((await rowFor("Venture Core").count()) === 1, "Loot item Venture Core should be listed");
  await search.fill("Yormandi Tongue");
  const tongue = await rowFor("Yormandi Tongue").innerText();
  assert(/Mira Voss/.test(tongue) && /\b4\b/.test(tongue), `Seeded Yormandi Tongue should be held by Mira: ${tongue}`);
  await search.fill("AD6B");
  assert(/Nova Reyes/.test(await rowFor("AD6B Ballistic Gatling").innerText()), "Seeded craft should be held by Nova");
  await search.fill("");

  await sharedOnly().click();
  const startShared = await rowCount();
  assert(startShared === 4, `Seed shares 4 items, got ${startShared}`);

  await rowFor("MG Scrip").click();
  const detail = page.getByTestId("items-detail");
  await detail.waitFor();
  const scrip = detail.locator("[data-testid=holding-row]").first();
  await scrip.getByLabel("Take MG Scrip as").selectOption({ label: "Nova Reyes (Skybreaker)" });
  await scrip.getByRole("button", { name: "Take", exact: true }).click();
  await page.waitForFunction((n) => document.querySelectorAll("[data-testid=items-table] .storage-row").length === n, startShared - 1);
  await sharedOnly().click();
  assert(/Nova Reyes/.test(await rowFor("MG Scrip").innerText()), "Taken MG Scrip should now be held by Nova");

  await rowFor("Venture Core").click();
  const form = detail.getByTestId("add-stock-form");
  await form.locator("input[name=quantity]").fill("2");
  await form.locator("select[name=holderId]").selectOption({ label: "Kade Lindqvist (Static)" });
  await form.locator("input[name=shared]").check();
  await form.getByRole("button", { name: "Add stock" }).click();
  await detail.getByTestId("holdings-list").waitFor();
  assert(/2/.test(await rowFor("Venture Core").innerText()), "Venture Core should now show 2 in storage");
  await sharedOnly().click();
  assert((await rowCount()) === startShared, "Newly shared Venture Core should be offered");
  await sharedOnly().click();

  await setShowEmpty(page, false);
  await search.fill("Venture Core");
  assert((await rowFor("Venture Core").count()) === 1, "Stocked Venture Core should stay listed once empties are hidden");
  await search.fill("");

  await pickMaterials();
  await page.getByTestId("storage-table").waitFor();
  await page.locator(".storage-row", { hasText: "Iron" }).first().locator(".storage-link").click();
  const materialDetail = page.getByTestId("storage-detail");
  await materialDetail.waitFor();
  const lines = materialDetail.getByTestId("holdings-list").locator("[data-testid=holding-row]");
  assert((await lines.count()) > 0, "Material detail should list its held lines");
  assert((await lines.filter({ hasText: "Shared" }).count()) > 0, "Iron detail should show holder and Shared controls");

  await page.getByRole("link", { name: "Crafting", exact: true }).click();
  await page.getByRole("heading", { name: "Craft planner" }).waitFor();
  const combo = page.getByRole("combobox").first();
  await combo.click();
  await combo.fill("Org Starter");
  await page.getByRole("option", { name: /Org Starter Cargo Kit/ }).first().click();
  await page.locator('input[type="number"]').first().fill("1");
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Mark crafted"));
    return btn && !btn.disabled;
  });
  await page.getByRole("button", { name: "Mark crafted / complete" }).click();
  await page.locator(".entry-list").getByRole("heading", { name: "Org Starter Cargo Kit" }).first().waitFor();
  await page.getByRole("link", { name: "Storage", exact: true }).click();
  await page.getByTestId("items-table").waitFor();
  await search.fill("Org Starter");
  const kit = await rowFor("Org Starter Cargo Kit").innerText();
  assert(/\b1\b/.test(kit), `A completed craft should stock its output: ${kit}`);
  await search.fill("");
  await pickMaterials();
  await page.getByTestId("storage-table").waitFor();
  const names = await page.locator(".storage-row .storage-link").allInnerTexts();
  assert(!names.includes("Org Starter Cargo Kit") && !names.includes("MG Scrip"), "Items must not leak into the Materials list");

  assert(errors.length === 0, `Page errors: ${errors.join(" | ")}`);
  console.log("e2e-storage-items: ok");
} finally {
  await browser.close();
}
