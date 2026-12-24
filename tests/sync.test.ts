import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { closeDb, collections, rawDb } from "@/lib/db";
import { GET } from "@/app/api/cron/route";
import * as admin from "@/lib/admin";
import { loadIpo, loadPreviousGmp } from "@/lib/ipos";
import { getMailStatus, sendMail } from "@/lib/mail";
import { detailsDue, getSource, syncDetailsIfDue, syncIfDue } from "@/lib/sync";
import type { Ipo } from "@/lib/types";
import { categoryRows, detailsPage, testRows } from "./feed-fixture";

let mongo: MongoMemoryServer;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  process.env.MONGODB_URI = mongo.getUri();
});
afterAll(async () => {
  await closeDb();
  await mongo?.stop();
});
beforeEach(async () => {
  await collections();
  await Promise.all((await rawDb().collections()).map((c) => c.deleteMany({})));
});

const t0 = new Date("2026-12-23T06:00:00Z");
const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
const feed = (change?: (rows: ReturnType<typeof testRows>) => void) => {
  const rows = testRows(t0);
  change?.(rows);
  return vi.fn(async (url: string) => Response.json({ reportTableData: url.includes("/333/") ? categoryRows : rows, totalPages: 1 })) as unknown as typeof fetch;
};

it("fetches once however many visitors arrive, then waits 5 minutes, or 15 at night", async () => {
  const fetcher = feed();
  const results = await Promise.all(Array.from({ length: 8 }, () => syncIfDue({ now: t0, fetcher })));
  expect(results.filter((r) => r.state === "ok")).toHaveLength(1);
  expect((await syncIfDue({ now: later(4), fetcher })).state).toBe("skipped");
  expect(fetcher).toHaveBeenCalledTimes(2); // GMP and subscription
  expect((await syncIfDue({ now: later(5), fetcher })).state).toBe("ok");
  const night = (minutes: number) => later(15 * 60 + minutes); // 2:30 am IST
  expect((await syncIfDue({ now: night(0), fetcher })).state).toBe("ok");
  expect((await syncIfDue({ now: night(14), fetcher })).state).toBe("skipped");
  expect((await syncIfDue({ now: night(15), fetcher })).state).toBe("ok");
  expect((await (await collections()).ipos.findOne({ _id: "test-brewing-ipo-1" }))?.categoriesAt).toEqual(new Date("2026-12-21T12:25:00Z"));
});

it("saves GMP history only on change, records a lost quote, and keeps extra details", async () => {
  const id = "test-brewing-ipo-1";
  const c = await collections();
  await syncIfDue({ now: t0, fetcher: feed() });
  await c.ipos.updateOne({ _id: id }, { $set: { "details.registrar": "R" } });
  await syncIfDue({ now: later(15), fetcher: feed() });
  await syncIfDue({ now: later(30), fetcher: feed((r) => { r[0]!["~gmp_percent_calc"] = "25.18"; }) });
  await syncIfDue({ now: later(45), fetcher: feed((r) => { r[0]!["~gmp_percent_calc"] = "0.00"; }) });
  const history = await c.gmp.find({ ipoId: id }).sort({ at: 1 }).toArray();
  expect(history.map((r) => r.value)).toEqual([10400, 10700, null]);
  expect(await c.gmp.countDocuments({ ipoId: "test-quiet-ipo-2" })).toBe(0);
  expect(await c.ipos.countDocuments()).toBe(6);
  expect((await c.ipos.findOne({ _id: id }))?.details?.registrar).toBe("R");
});

it("keeps old data after an error, and stops after a block until a manual sync works", async () => {
  await syncIfDue({ now: t0, fetcher: feed() });
  const status = (code: number) => (async () => new Response("", { status: code })) as unknown as typeof fetch;
  expect((await syncIfDue({ now: later(15), fetcher: status(500) })).state).toBe("error");
  expect((await syncIfDue({ now: later(30), fetcher: status(403) })).state).toBe("blocked");
  expect((await syncIfDue({ now: later(9999), fetcher: feed() })).state).toBe("skipped");
  expect(await getSource()).toMatchObject({ state: "blocked", lastSuccessAt: t0 });
  expect(await (await collections()).ipos.countDocuments()).toBe(6);
  await syncIfDue({ now: later(10_000), fetcher: feed(), force: true });
  expect((await getSource()).state).toBe("ok");
});

it("finds yesterday's closing GMP for the daily change", async () => {
  const id = "test-brewing-ipo-1";
  const day = 24 * 60;
  await syncIfDue({ now: t0, fetcher: feed() });
  await syncIfDue({ now: later(60), fetcher: feed((r) => { r[0]!["~gmp_percent_calc"] = "25.18"; }) });
  await syncIfDue({ now: later(day), fetcher: feed((r) => { r[0]!["~gmp_percent_calc"] = "26.12"; }) });
  expect((await loadPreviousGmp([id], later(60))).has(id)).toBe(false);
  expect((await loadPreviousGmp([id], later(day + 1))).get(id)).toBe(10700);
});

it("still saves GMP when only the subscription feed fails", async () => {
  const good = feed();
  const fetcher = (async (url: string) => (url.includes("/333/") ? new Response("", { status: 500 }) : good(url))) as unknown as typeof fetch;
  expect((await syncIfDue({ now: t0, fetcher })).state).toBe("error");
  expect(await (await collections()).ipos.countDocuments()).toBe(6);
});

const details = () => vi.fn(async (url: string) => {
  if (!url.includes("data-read/161")) return new Response(detailsPage());
  return Response.json({ reportTableData: [
    { "~id": "91", "~urlrewrite_folder_name": "test-brewing-ipo", "~issue_open_date_plan": "2026-12-22" },
    { "~id": "92", "~urlrewrite_folder_name": "test-quiet-ipo", "~issue_open_date_plan": "2020-01-01" }, // same name, other year
    { "~id": "93", "~urlrewrite_folder_name": "test-listed-ipo", "~issue_open_date_plan": "2026-12-11" },
  ] });
});

it("matches IPOs across sites, loads details once, and leaves live data alone", async () => {
  const c = await collections();
  await syncIfDue({ now: t0, fetcher: feed() });
  const fetcher = details();
  expect(await syncDetailsIfDue({ now: t0, limit: 1, fetcher: fetcher as unknown as typeof fetch })).toEqual({ state: "ok", count: 1 });
  expect(fetcher.mock.calls.at(-1)![0]).toBe("https://www.chittorgarh.com/ipo/test-brewing-ipo/91/"); // open before listed
  expect((await c.ipos.findOne({ _id: "test-quiet-ipo-2" }))?.detailsUrl).toBeUndefined();
  await syncDetailsIfDue({ now: later(15), fetcher: fetcher as unknown as typeof fetch });
  await syncDetailsIfDue({ now: later(30), fetcher: fetcher as unknown as typeof fetch });
  expect(fetcher).toHaveBeenCalledTimes(3); // the list once, then one page per IPO
  await syncIfDue({ now: later(30), fetcher: feed() });
  expect(await c.ipos.findOne({ _id: "test-brewing-ipo-1" })).toMatchObject({ gmpPaise: 10400, categories: { retail: 7.84 }, details: { registrar: "Test Registrar" } });
});

it("stops the details source on a bot check without stopping GMP", async () => {
  await syncIfDue({ now: t0, fetcher: feed() });
  const list = details();
  const fetcher = vi.fn(async (url: string) => (url.includes("data-read") ? list(url) : new Response("<title>Just a moment...</title>")));
  expect((await syncDetailsIfDue({ now: t0, fetcher: fetcher as unknown as typeof fetch })).state).toBe("blocked");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect((await syncDetailsIfDue({ now: later(9999), fetcher: fetcher as unknown as typeof fetch })).state).toBe("skipped");
  expect((await syncIfDue({ now: later(15), fetcher: feed() })).state).toBe("ok");
});

it("rechecks details only while they can change", () => {
  const ipo = (status: Ipo["status"], bidsAt: string, hoursOld: number) =>
    detailsDue({ status, close: "2026-12-23", details: { source: { fetchedAt: new Date(t0.getTime() - hoursOld * 3600_000) }, bids: { at: new Date(bidsAt) } } as Ipo["details"] }, t0);
  expect([ipo("open", "2026-12-23T05:00:00Z", 0.5), ipo("open", "2026-12-23T05:00:00Z", 1.5)]).toEqual([false, true]);
  expect([ipo("closed", "2026-12-23T09:00:00Z", 4), ipo("closed", "2026-12-23T12:00:00Z", 4)]).toEqual([true, false]);
  expect(ipo("listed", "2026-12-23T09:00:00Z", 999)).toBe(false);
});

it("keeps an admin's GMP through later refreshes until it is removed", async () => {
  const id = "test-brewing-ipo-1";
  await syncIfDue({ now: t0, fetcher: feed() });
  expect(await admin.correctGmp("a@example.com", id, "abc")).toMatch(/rupees/);
  expect(await admin.correctGmp("a@example.com", id, "-3.5")).toBeNull();
  await syncIfDue({ now: later(15), fetcher: feed() });
  expect((await loadIpo(id))!.ipo).toMatchObject({ gmpPaise: -350, gmpByHand: true });
  await admin.correctGmp("a@example.com", id, "");
  expect((await loadIpo(id))!.ipo.gmpPaise).toBeNull();
  await admin.clearCorrection("a@example.com", id);
  expect((await loadIpo(id))!.ipo.gmpPaise).toBe(10400);
  expect((await admin.recentActions()).length).toBeGreaterThanOrEqual(3);
});

it("limits manual refreshes and recovers from a block", async () => {
  await syncIfDue({ now: t0, fetcher: (async () => new Response("", { status: 403 })) as unknown as typeof fetch });
  const fetcher = feed();
  expect(await admin.refreshSource("a@example.com", "investorgain", later(5), fetcher)).toBeNull();
  expect((await getSource()).state).toBe("ok");
  expect(await admin.refreshSource("a@example.com", "investorgain", later(6), fetcher)).toMatch(/2 minutes/);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("records failed login emails without the address, until one works", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const send = vi.fn().mockRejectedValue(Object.assign(new Error("bad login for who@example.com"), { code: "EAUTH" }));
  const go = () => sendMail({ to: "who@example.com", subject: "s", text: "t" }, { from: "f", transport: { sendMail: send } });
  await expect(go()).rejects.toThrow("Login email failed");
  await expect(go()).rejects.toThrow("Login email failed");
  const status = await getMailStatus();
  expect(status).toMatchObject({ failures: 2, lastError: expect.stringContaining("app password") });
  expect(JSON.stringify([status, quiet.mock.calls])).not.toContain("who@");
  send.mockResolvedValue({});
  await go();
  expect(await getMailStatus()).toMatchObject({ failures: 0, lastError: null, lastSentAt: expect.any(Date) });
  quiet.mockRestore();
});

it("has no admins by default, and protects the scheduler address", async () => {
  expect(admin.isAdmin("a@example.com")).toBe(false);
  const call = (auth?: string) => GET(new Request("http://x/api/cron", { headers: auth ? { authorization: auth } : {} }));
  expect((await call()).status).toBe(404);
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.stubEnv("ADMIN_EMAILS", "A@example.com");
  expect([(await call()).status, (await call("Bearer nope")).status]).toEqual([401, 401]);
  expect([admin.isAdmin("a@example.com"), admin.isAdmin("")]).toEqual([true, false]);
  vi.unstubAllEnvs();
});
