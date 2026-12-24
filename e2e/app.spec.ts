import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

test("list shows GMP, filters and searches at 360px", async ({ page }) => {
  await page.goto("/");
  const cardOf = (name: string) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
  const card = cardOf("Test Brewing");
  await expect(card).toContainText("₹104");
  await expect(card).toContainText("+24.47%");
  await expect(cardOf("Test Quiet")).toContainText("Not quoted");
  await expect(cardOf("Test Falling")).toContainText("−₹5");
  await expect(cardOf("Demo Industries")).toContainText("DEMO");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "SME", exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.getByLabel("Search IPOs by name").fill("zzz");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No IPOs match")).toBeVisible();
});

test("card counts down, shares its link and leads to the next step", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.goto("/");
  const card = page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Demo Industries" }) });
  for (const text of ["₹190 to ₹200", "75 shares", "₹600 Cr", "Allotment date", "Listing date", "₹15,000", "4.22x", "Mainboard"]) await expect(card).toContainText(text);
  const clock = card.getByTestId("countdown");
  await expect(clock).toHaveText(/\d\dh\d\dm\d\ds$/);
  const before = await clock.textContent();
  await expect.poll(() => clock.textContent()).not.toBe(before);
  await card.getByRole("button", { name: "Share Demo Industries" }).click();
  await expect(card.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("http://localhost:3100/ipo/demo-industries");
  await noSidewaysScroll(page);
  // Anywhere on the card opens the IPO, but its buttons keep their own job.
  await card.getByRole("link", { name: "How to apply: Demo Industries" }).click();
  await expect(page).toHaveURL(/demo-industries#apply/);
  await expect(page.getByRole("heading", { name: "How to apply" })).toBeInViewport();
  await page.goBack();
  await card.click({ position: { x: 20, y: 20 } });
  await expect(page).toHaveURL(/demo-industries$/);
});

test("detail page breaks subscription down by shares and applications", async ({ page }) => {
  await page.goto("/ipo/demo-industries");
  const shares = page.getByRole("table", { name: "Shares" }), apps = page.getByRole("table", { name: "Applications by category" });
  await expect(shares.getByRole("row", { name: /^Retail.* 1.05 Cr 6.62 Cr 6.3x/ })).toBeVisible();
  await expect(shares.getByRole("row", { name: /^Total 3 Cr 12.6 Cr 4.22x/ })).toBeVisible();
  // sNII minimum is 14 lots (1,050 shares): 15,00,000 / 1,050 reserved, 78,00,000 / 1,050 at most
  await expect(apps.getByRole("row", { name: /^sNII.* 1,428 ≤ 7,428 ≤ 5.2x/ })).toBeVisible();
  await expect(apps.getByRole("row", { name: /^Retail.* 1.4 L ~7 L ~5.0x/ })).toBeVisible();
  await expect(page.getByText("7,10,000", { exact: true })).toBeVisible();
  await expect(page.getByText("For information only")).toHaveCount(0);
  for (const url of ["/", "/gmp", "/chances"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Last updated/)).toHaveCount(0);
  }
  await page.goto("/ipo/demo-industries");
  for (const table of [shares, apps]) expect(await table.evaluate((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth)).toBe(0);
  await noSidewaysScroll(page);
});

test("detail pages show figures, gaps and demo sections", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "View Test Brewing" }).click();
  await expect(page.getByRole("heading", { name: "Test Brewing" })).toBeVisible();
  await expect(page.getByText("₹529")).toBeVisible();
  await expect(page.getByText("₹3,640")).toBeVisible();
  await expect(page.getByText("Not loaded yet.").first()).toBeVisible();
  await noSidewaysScroll(page);
  await page.goto("/ipo/demo-industries");
  await expect(page.getByText("every figure here are invented")).toBeVisible();
  await expect(page.getByText("Demo Growth Fund")).toBeVisible();
  // 1,40,000 winners among 6,98,392 to 7,10,000 retail applications: 19.7% to 20.05%
  await expect(page.getByRole("row", { name: /^Retail 1 in 5 20% 1,40,000/ })).toBeVisible();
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
  await expect(page.getByRole("row", { name: /Test Listed \+38.98% \+30.71% 8.3 lower/ })).toBeVisible();
  await noSidewaysScroll(page);
});

test("chances page shows odds for every category of open and closed IPOs", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Chances" }).click();
  await expect(page.getByRole("heading", { name: "Allotment chances" })).toBeVisible();
  const demo = page.getByRole("region", { name: "Open now" }).getByRole("listitem").filter({ hasText: "Demo Industries" });
  await expect(demo).toContainText("1 in 5"); // 1,40,000 winners among about 7,04,000
  for (const text of ["Retail", "sNII", "bNII", "20%", "₹15,000", "₹2,10,000", "₹10,05,000"]) await expect(demo).toContainText(text);
  const combs = demo.getByTestId("comb");
  await expect(combs).toHaveCount(3);
  expect(await combs.evaluateAll((all) => all.map((c) => c.getAttribute("data-filled")))).toEqual(["20", "19", "68"]);
  // A comb filled to 100% must sit exactly on the empty one behind it.
  const shape = await page.evaluate(() => {
    const box = (e: Element) => { const b = (e as SVGGraphicsElement).getBBox(); return [b.x, b.y, b.width, b.height].map(Math.round); };
    const [view, bottom] = [document.querySelector<SVGSVGElement>("[data-testid=comb]")!, document.querySelector("[data-testid=comb] > path")!];
    const back = document.querySelector("#comb path")!.cloneNode() as SVGPathElement;
    view.append(back);
    const out = { back: box(back), front: box(bottom), size: [view.viewBox.baseVal.width, view.viewBox.baseVal.height] as const };
    back.remove();
    return out;
  });
  const [x, y, width, height] = shape.back as [number, number, number, number];
  expect(Math.abs(2 * x + width - shape.size[0])).toBeLessThanOrEqual(2); // centred both ways
  expect(Math.abs(2 * y + height - shape.size[1])).toBeLessThanOrEqual(2);
  expect(Math.abs(y + height - shape.front[1]! - shape.front[3]!)).toBeLessThanOrEqual(1); // same bottom edge
  const [first, second] = [(await combs.nth(0).boundingBox())!, (await combs.nth(1).boundingBox())!];
  expect(second.y).toBeGreaterThan(first.y + first.height); // categories are stacked
  await expect(page.getByText("No chance worked out yet")).toContainText("Test Finished"); // closed, no bid data
  await expect(page.getByRole("main")).not.toContainText("Test Listed");
  await expect(page.getByRole("main")).not.toContainText("Test Future");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "SME", exact: true }).click();
  await expect(demo).toHaveCount(0);
  expect((await page.goto("/calculator"))?.status()).toBe(404);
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
  for (const url of ["/gmp", "/chances", "/allotment", "/ipo/demo-industries"]) await page.goto(url);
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

test("a page left open fetches newer figures by itself", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  // The countdown only moves once the page's own timers are running.
  const clock = page.getByTestId("countdown").first();
  const before = await clock.textContent();
  await expect.poll(() => clock.textContent()).not.toBe(before);
  const refreshed = page.waitForRequest((r) => r.headers()["rsc"] === "1" && !r.headers()["next-router-prefetch"] && new URL(r.url()).pathname === "/");
  await page.clock.runFor(61_000);
  await refreshed;
});
