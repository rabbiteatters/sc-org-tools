import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3201/sc-org-tools";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const side = page.getByTestId("category-sidebar");
const button = (name) => side.getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) });
const pick = (name) => button(name).click();
const countOf = async (name) => Number((await button(name).innerText()).match(/(\d+)\s*$/)?.[1]);
const names = async () =>
  (await page.locator("[data-testid=items-table] .storage-row td:first-child").allInnerTexts()).map((s) => s.trim());

try {
  await page.goto(`${base}/storage/`, { waitUntil: "networkidle", timeout: 120_000 });
  await side.waitFor();
  await page.getByTestId("items-table").waitFor();

  const total = await countOf("All items");
  assert(total > 900, `All items should cover materials, loot and crafted gear, got ${total}`);
  for (const group of ["Armor", "Weapons", "Ship components", "Materials", "Currency & medals"]) {
    assert((await button(group).count()) === 1, `Sidebar should offer ${group}`);
  }
  assert((await names()).length === total, "All items should list every item");

  await pick("Armor");
  await pick("Helmets");
  let list = await names();
  assert(list.includes("Ace Interceptor Helmet") && list.includes("ADP-mk4 Helmet Woodland"), "Helmets should include loot and crafted helmets");
  assert(!list.includes("Coda Pistol") && !list.includes("Monde Arms"), "Helmets should not include pistols or arms");
  assert(list.length === (await countOf("Helmets")), "Row count should equal the Helmets badge");
  await pick("Armor");
  list = await names();
  assert(list.includes("Monde Arms") && list.includes("Ace Interceptor Helmet"), "Armor group should include every armor sub-category");
  assert(list.length === (await countOf("Armor")), "Row count should equal the Armor badge");

  await pick("Weapons");
  await pick("Pistols");
  list = await names();
  assert(list.includes("Arclight Pistol") && list.includes("Coda Pistol") && !list.includes("Arclight Pistol Battery (30 cap)"), "Pistols exclude magazines");
  assert(list.length === (await countOf("Pistols")), "Pistol rows should equal badge");
  await page.getByTestId("items-sort").selectOption("name-desc");
  list = await names();
  assert(list[0].localeCompare(list[list.length - 1]) > 0, "Sort Z to A failed");

  await pick("Currency & medals");
  list = await names();
  assert(list.includes("MG Scrip") && list.includes("Wikelo Favor") && !list.includes("Venture Core"), `Currency category: ${list}`);

  await pick("Materials");
  await pick("Gems");
  await page.getByTestId("storage-table").waitFor();
  const gems = await countOf("Gems");
  const gemRows = await page.locator("[data-testid=storage-table] .storage-row").count();
  assert(gems > 5 && gemRows === gems, `Gems category should list ${gems} rows, got ${gemRows}`);
  assert((await page.locator("[data-testid=storage-table] .storage-row", { hasText: /^Iron/ }).count()) === 0, "Iron is not a gem");
  await page.getByTestId("storage-sort").selectOption("name:desc");
  const gemNames = (await page.locator("[data-testid=storage-table] .storage-row td:first-child").allInnerTexts()).map((s) => s.replace("◆", "").trim());
  assert(gemNames[0].localeCompare(gemNames[gemNames.length - 1]) > 0, `Name Z to A sort failed: ${gemNames}`);

  await side.getByRole("button", { name: /^All items/ }).click();
  await page.getByTestId("items-table").waitFor();
  assert((await names()).length === total, "All items should restore the full list");

  assert(errors.length === 0, `Page errors: ${errors.join("; ")}`);
  console.log("e2e-storage-categories: ok");
} finally {
  await browser.close();
}
