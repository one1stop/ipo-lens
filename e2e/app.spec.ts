import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

test("list shows GMP, filters and searches at 360px", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("link", { name: /Test Brewing/ });
  await expect(card).toContainText("₹104");
  await expect(card).toContainText("+24.47%");
  await expect(page.getByRole("link", { name: /Test Quiet/ })).toContainText("Not quoted");
  await expect(page.getByRole("link", { name: /Test Falling/ })).toContainText("−₹5");
  await expect(page.getByRole("link", { name: /Demo Industries/ })).toContainText("DEMO");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "SME", exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.getByLabel("Search IPOs by name").fill("zzz");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No IPOs match")).toBeVisible();
});

test("detail pages show figures, gaps and demo sections", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Test Brewing/ }).click();
  await expect(page.getByRole("heading", { name: "Test Brewing" })).toBeVisible();
  await expect(page.getByText("₹529")).toBeVisible();
  await expect(page.getByText("₹3,640")).toBeVisible();
  await expect(page.getByText("Not loaded yet.").first()).toBeVisible();
  await noSidewaysScroll(page);
  await page.goto("/ipo/demo-industries");
  await expect(page.getByText("every figure here are invented")).toBeVisible();
  await expect(page.getByText("Demo Growth Fund")).toBeVisible();
  // 1,40,000 winners among 6,98,392 to 7,10,000 retail applications: 19.7% to 20.05%
  await expect(page.getByRole("row", { name: /^Retail 20% 1,40,000/ })).toBeVisible();
  await noSidewaysScroll(page);
  expect((await page.goto("/ipo/nope"))?.status()).toBe(404);
});

test("login refuses a wrong code", async ({ page }) => {
  await page.goto("/account");
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Login code").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("wrong or has expired")).toBeVisible();
  await noSidewaysScroll(page);
});

test("GMP dashboard ranks IPOs and shows the track record", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "GMP" }).click();
  await expect(page.getByRole("heading", { name: "GMP", exact: true })).toBeVisible();
  const rows = page.getByRole("list", { name: "Current GMP" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Test Future"); // 61.73%, the highest
  await expect(page.getByText("Test Quiet")).toBeVisible();
  await expect(page.getByRole("row", { name: /Test Listed \+38.98% \+30.71%/ })).toBeVisible();
  await noSidewaysScroll(page);
});

test("calculator handles several accounts, categories and other IPOs", async ({ page }) => {
  await page.goto("/calculator?ipo=demo-industries");
  await expect(page.getByTestId("blocked")).toHaveText("₹15,000");
  await page.getByLabel("Accounts").fill("3");
  await expect(page.getByTestId("blocked")).toHaveText("₹45,000");
  await expect(page.getByTestId("any")).toHaveText("48–49%"); // 1 - (1 - 0.197..0.2005)^3
  await page.getByLabel("GMP per share").fill("-10");
  await expect(page.getByTestId("win-profit")).toHaveText("−₹750");
  await page.getByLabel("Category").selectOption("bNII");
  await expect(page.getByTestId("blocked")).toHaveText("₹30,15,000");
  await noSidewaysScroll(page);
  await page.getByLabel("IPO", { exact: true }).selectOption({ label: "Test Future (upcoming)" });
  await expect(page).toHaveURL(/test-future/);
  await expect(page.getByTestId("blocked")).toHaveText("₹2,59,200");
  await expect(page.getByTestId("any")).toHaveText("Not known yet");
});

test("saves a PAN, records an allotment and deletes everything", async ({ page, context }) => {
  test.setTimeout(60_000);
  const PAN = "ABCPE1234F"; // made up
  const log = () => readFileSync(join(tmpdir(), "ipo-lens-e2e.log"), "utf8");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  page.on("dialog", (d) => d.accept());
  expect((await page.request.get("/account/export")).status()).toBe(401);
  await page.goto("/allotment");
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("family@example.com");
  const before = log().length;
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Login code").waitFor();
  await expect.poll(() => log().slice(before)).toMatch(/only\): \d{6}/);
  await page.getByLabel("Login code").fill(log().slice(before).match(/only\): (\d{6})/)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.getByLabel("Name").fill("Mum");
  await page.getByLabel("PAN", { exact: true }).fill("ABC123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Save PAN" }).click();
  await expect(page.getByText("doesn't look like a PAN")).toBeVisible();
  await page.getByLabel("PAN", { exact: true }).fill(PAN.toLowerCase());
  await page.getByRole("button", { name: "Save PAN" }).click();
  await expect(page.getByText("ABCxxxxx4F")).toBeVisible();
  expect(await page.content()).not.toContain(PAN);
  await noSidewaysScroll(page);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Allotment" }).click();
  await page.getByLabel("IPO", { exact: true }).selectOption({ label: "Test Listed (listed)" });
  await expect(page).toHaveURL(/test-listed/);
  await page.getByRole("button", { name: "Copy PAN for Mum" }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PAN);
  await page.getByLabel("Result").selectOption("allotted");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Didn't apply? Remove it" })).toBeVisible();
  await noSidewaysScroll(page);

  await page.goto("/account");
  await expect(page.getByText("1 of 1")).toBeVisible();
  await expect(page.getByText(/at listing/)).toBeVisible();
  const exported = await (await page.request.get("/account/export")).text();
  expect(exported).toContain("Test Listed");
  expect(exported).not.toContain(PAN);
  await page.getByRole("button", { name: "Delete all PANs" }).click();
  await expect(page.getByText("No PANs saved yet.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  expect(log().toUpperCase()).not.toContain(PAN);
});

async function signIn(page: Page, email: string) {
  const log = () => readFileSync(join(tmpdir(), "ipo-lens-e2e.log"), "utf8");
  await page.goto("/account");
  await page.getByLabel("Email").fill(email);
  const before = log().length;
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect.poll(() => log().slice(before)).toMatch(/only\): \d{6}/);
  await page.getByLabel("Login code").fill(log().slice(before).match(/only\): (\d{6})/)![1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("only an admin can correct a GMP", async ({ page }) => {
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await signIn(page, "admin@example.com");
  await page.getByRole("link", { name: "Admin tools" }).click();
  await expect(page.getByText("Email is not set up")).toBeVisible();
  await page.getByLabel("IPO", { exact: true }).selectOption({ label: "Test Quiet" });
  await page.getByLabel("Correct GMP").fill("7");
  await page.getByRole("button", { name: "Use this GMP" }).click();
  await expect(page.getByText("Test Quiet: ₹7")).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Remove correction for Test Quiet" }).click();
  await expect(page.getByText("Test Quiet: ₹7")).toHaveCount(0);
});

test("alerts count down once seen, and pages run under the security policy", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const policy = (await page.goto("/"))?.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("'strict-dynamic'");
  expect(policy).not.toContain("unsafe-eval");
  await page.getByRole("link", { name: /Alerts/ }).click();
  await expect(page.getByRole("heading", { name: "Alerts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alerts", exact: true })).toHaveText("");
  await noSidewaysScroll(page);
  for (const url of ["/gmp", "/calculator", "/allotment", "/ipo/demo-industries"]) await page.goto(url);
  expect(errors).toEqual([]);
});

test("is installable and shows an offline page", async ({ page, context }) => {
  await page.goto("/");
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto("/gmp").catch(() => {});
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
});
