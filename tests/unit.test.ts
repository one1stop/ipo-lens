import { buildAlerts } from "@/lib/alerts";
import type { Ipo } from "@/lib/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isAllowed } from "@/lib/auth";
import { crore, day, istNow, percent, rupees } from "@/lib/format";
import { plan } from "@/lib/calculator";
import { accuracy, deriveGmpPaise, gmpKpis, outcome } from "@/lib/gmp";
import { anyOf, averageRetailLots, chanceText, chances, chancesIfBidsGrow, isTrust, sharesAbove, sizes } from "@/lib/allotment";
import { parseDetails } from "@/lib/chittorgarh";
import { clean } from "@/lib/fetching";
import { feedUrl, fetchCategories, fetchIpos, parseRow } from "@/lib/investorgain";
import { effectiveStatus, filterSchema, selectIpos } from "@/lib/ipos";
import { categoryRows, detailsPage, testRows } from "./feed-fixture";

const now = new Date("2026-12-23T09:34:00Z");
const ipos = testRows(now).map((r) => parseRow(r, now)!);

describe("GMP", () => {
  it.each([[24.47, 42500, 10400], [0.51, 9800, 50], [0.77, 1300, 10], [-5, 10000, -500], [0, 900, null], [null, 900, null], [5, null, null]])(
    "%s%% of %s paise is %s", (pct, price, want) => expect(deriveGmpPaise(pct, price)).toBe(want));
  it("matches the spec's worked example", () => {
    expect(gmpKpis(4000, 20000, 75)).toEqual({ listingPaise: 24000, gainPercent: 20, profitPerLotPaise: 300000 });
    expect(gmpKpis(null, 20000, 75)).toBeNull();
    expect(gmpKpis(0, 20000, 75)?.gainPercent).toBe(0);
  });
});

describe("GMP track record", () => {
  it("compares GMP with the listing price", () => {
    const list = [outcome(4950, 12700, 16600)!, outcome(100, 17800, 14240)!, outcome(-500, 10000, 9000)!];
    expect(list.map((o) => o.directionRight)).toEqual([true, false, true]);
    expect(list[2]).toMatchObject({ gmpPercent: -5, miss: expect.closeTo(-5) });
    expect(accuracy(list)).toMatchObject({ count: 3, right: 2, averageMiss: expect.closeTo((8.268 - 0 + 20.562 + 5) / 3, 0) });
    expect([outcome(null, 100, 100), outcome(5, 100, null), accuracy([])]).toEqual([null, null, null]);
  });
});

describe("calculator", () => {
  const base = { applyShares: 75, winShares: 75, pricePaise: 20000, gmpPaise: 4000, low: 0.2, high: 0.2 };
  it("matches the spec's worked examples", () => {
    expect(plan({ ...base, accounts: 1 })).toMatchObject({ blockedPaise: 1_500_000, winProfitPaise: 300_000, profitPaise: { low: 60_000, high: 60_000 } });
    expect(plan({ ...base, accounts: 2 }).any!.low).toBeCloseTo(0.36);
  });
  it("keeps ranges in order when GMP is negative, and handles unknowns", () => {
    const loss = plan({ ...base, accounts: 3, high: 0.4, gmpPaise: -1000 });
    expect(loss.profitPaise).toEqual({ low: expect.closeTo(-90_000), high: expect.closeTo(-45_000) });
    expect(plan({ ...base, accounts: 1, high: null })).toMatchObject({ any: { low: expect.closeTo(0.2), high: null }, profitPaise: { low: 60_000, high: null } });
    expect(plan({ ...base, accounts: 1, high: null, gmpPaise: -1000 }).profitPaise).toBeNull();
    expect(plan({ ...base, accounts: 1, low: null, high: null })).toMatchObject({ any: null, wins: null, profitPaise: null, blockedPaise: 1_500_000 });
    expect(plan({ ...base, accounts: 1, gmpPaise: null })).toMatchObject({ winProfitPaise: null, profitPaise: null });
  });
});

describe("feed parsing", () => {
  it("reads every field", () => {
    expect(ipos[0]).toMatchObject({
      _id: "test-brewing-ipo-1", name: "Test Brewing", type: "Mainboard", status: "open", pricePaise: 42500, gmpPaise: 10400, gmpHighPaise: 12000,
      lotSize: 35, issueSizePaise: 429_070_000_000, peRatio: 33.8, subscriptionTimes: 64.75, hasAnchor: true, open: "2026-12-22", sourceUpdatedLabel: "23-Dec 14:02",
    });
    expect(ipos[1]).toMatchObject({ gmpPaise: null, exchange: "NSE SME", type: "SME" });
    expect(ipos[3]!.subscriptionTimes).toBeNull();
    expect(ipos[4]!.allotmentOut).toBe(true);
    expect(ipos[5]!.listedPricePaise).toBe(16600);
  });
  it("cleans HTML", () => {
    expect(clean("<b>A &amp; B</b>&#8377;5")).toBe("A & B ₹5");
    expect(clean(" -- ")).toBeNull();
  });
  it("builds the address for the IST month and April to March year", () => {
    expect(feedUrl(1, now)).toContain("/331/1/12/2026/2026-27/0/all?search=&v=1997798");
    expect(feedUrl(1, new Date("2027-03-31T19:00:00Z"))).toContain("/1/4/2027/2027-28/");
  });
  const reply = (body: string, status = 200, headers = {}) => vi.fn(async () => new Response(body, { status, headers })) as unknown as typeof fetch;
  it.each([
    ["403", reply("", 403), true], ["429", reply("", 429), true], ["challenge", reply("<title>Challenge</title>"), true],
    ["500", reply("", 500), false], ["empty", reply('{"reportTableData":[]}'), false], ["changed format", reply('{"reportTableData":[{"a":1}]}'), false],
  ])("fails clearly on %s, after one request", async (_, fetcher, blocked) => {
    await expect(fetchIpos(now, fetcher)).rejects.toMatchObject({ blocked });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("category feed", () => {
  it("reads times by category and keeps a real zero", async () => {
    const got = await fetchCategories(now, (async () => Response.json({ reportTableData: categoryRows })) as unknown as typeof fetch);
    expect(got.get("1")).toEqual({ qib: 178, nii: 46.57, bnii: 53.71, snii: 32.29, retail: 7.84 });
    expect(got.get("2")).toMatchObject({ qib: 0, nii: null });
  });
});

describe("details page", () => {
  const d = parseDetails(detailsPage(), "https://example.com/x", now);
  it("reads embedded data and tables", () => {
    expect(d).toMatchObject({
      registrar: "Test Registrar", faceValuePaise: 100, freshIssuePaise: 0, ofsPaise: 3_672_802_697_500, leadManagers: ["First Capital", "Second & Co"],
      promoterHolding: { before: "100%", after: "85.00%" }, documents: [{ label: "RHP", url: "https://example.com/rhp.pdf" }],
      sellers: [{ name: "Big Holder", shares: 86418887 }],
    });
    expect(d.reservation.map((r) => r.category)).toEqual(["Anchor", "QIB (without anchor)", "bNII (above ₹10 lakh)", "sNII (₹2 to 10 lakh)", "Retail"]);
    expect(d.financials[0]).toEqual({ period: "30 Sep 2026", incomePaise: 5_543_380_000_000, patPaise: 306_390_000_000 });
    expect(d.kpis).toEqual([{ label: "As of", value: "Sep 30, 2026" }, { label: "ROE", value: "12.95%" }]);
    expect(d.bids).toMatchObject({ at: new Date("2026-12-21T12:24:00Z"), totalApplications: 5898254, retailApplications: null });
  });
  it("stops on a bot check and on a changed page", () => {
    expect(() => parseDetails("<title>Just a moment...</title>", "", now)).toThrow(expect.objectContaining({ blocked: true }));
    expect(() => parseDetails("<html></html>", "", now)).toThrow(expect.objectContaining({ blocked: false }));
  });
  const ipo = { type: "Mainboard" as const, pricePaise: 42500, lotSize: 35, details: d };
  it("works out allotment chances as honest ranges", () => {
    expect([sharesAbove(2e7, 42500, 35), sharesAbove(1e8, 42500, 35)]).toEqual([490, 2380]);
    const [retail, snii, bnii] = chances(ipo);
    expect([retail!.winners, snii!.winners, bnii!.winners]).toEqual([864188, 8818, 17636]);
    expect(retail!.low).toBeCloseTo(864188 / 5898254, 6);
    expect(retail!.high).toBeCloseTo(864188 / (5898254 - 139517910 / 490 - 464171890 / 2380), 6);
    expect([chanceText(retail!), chanceText(snii!), chanceText(bnii!)]).toEqual(["15–16%", "3.1% or more", "9% or more"]);
  });
  it("gives application sizes, average lots and growth scenarios", () => {
    expect(sizes(ipo).map((s) => [s.applyShares, s.winShares])).toEqual([[35, 35], [490, 490], [2380, 490]]);
    expect(sizes({ type: "SME", pricePaise: 7200, lotSize: 1600 })).toEqual([{ category: "Individual", applyShares: 3200, winShares: 3200 }]);
    expect(averageRetailLots(ipo)!.low).toBeCloseTo(237037395 / 35 / 5898254, 6);
    expect(chancesIfBidsGrow(ipo, 1)[0]!.low).toBeCloseTo(chances(ipo)[0]!.low, 6);
    expect(chancesIfBidsGrow(ipo, 4)[0]!.low).toBeCloseTo(chances(ipo)[0]!.low / 4, 6);
  });
  it("spots trusts, which the lottery rules do not cover", () => {
    expect(["NDR InvIT Trust", "Some REIT", "Invitation Homes"].map(isTrust)).toEqual([true, true, false]);
  });
  it("lowers the chance when live bids have grown, and handles undersubscription", () => {
    const live = (retail: number) => chances({ ...ipo, categories: { qib: 1, nii: 1, bnii: 1, snii: 0.5, retail } });
    expect(live(15.68)[0]!.low).toBeCloseTo(chances(ipo)[0]!.low / 2, 3);
    expect(live(0.9).map(chanceText)).toEqual(["Near certain", "Near certain", "Near certain"]);
  });
  it("covers the spec example, SME and missing data", () => {
    const zero = { qib: 0, nii: 0, bnii: 0, snii: 0, others: 0 };
    const bids = { at: now, offered: { ...zero, retail: 1_000_000 }, bid: { ...zero, retail: 7_000_000 }, totalApplications: 50_000, retailApplications: 50_000 };
    const spec = chances({ type: "Mainboard", pricePaise: 10_000, lotSize: 100, details: { bids } })[0]!;
    expect([spec.winners, spec.low, spec.high]).toEqual([10_000, 0.2, 0.2]);
    expect(anyOf(0.2, 2)).toBeCloseTo(0.36);
    expect(chances({ type: "SME", pricePaise: 7200, lotSize: 1600, details: { bids } })).toEqual([{ category: "Individual", winners: 312, low: 1 / 7, high: 1 / 7 }]);
    expect(chances({ type: "Mainboard", pricePaise: null, lotSize: 100, details: { bids } })).toEqual([]);
  });
});

describe("list", () => {
  const pick = (f: object) => selectIpos(ipos, filterSchema.parse(f)).map((i) => i.name);
  it("filters, sorts and searches", () => {
    expect(pick({ sort: "gmp" })).toEqual(["Test Brewing", "Test Falling", "Test Quiet"]);
    expect(pick({ type: "sme" })).toEqual(["Test Quiet"]);
    expect(pick({ q: "LISTED" })).toEqual(["Test Listed"]);
    expect(filterSchema.parse({ tab: "nope", q: ["a", "b"] })).toEqual({ tab: "open", type: "all", sort: "date", q: "" });
  });
  it("closes bidding at 5 PM IST", () => {
    const ipo = { status: "open", close: "2026-12-23" } as const;
    expect(effectiveStatus(ipo, new Date("2026-12-23T11:29:00Z"))).toBe("open");
    expect(effectiveStatus(ipo, new Date("2026-12-23T11:30:00Z"))).toBe("closed");
  });
});

it("formats Indian money and dates", () => {
  expect(rupees(12_345_678_00)).toBe("₹1,23,45,678");
  expect(rupees(-350)).toBe("−₹3.50");
  expect(crore(429_070_000_000)).toBe("₹429.07 Cr");
  expect(percent(5, true)).toBe("+5.00%");
  expect(day("2026-12-23")).toBe("23 Dec");
  expect(istNow(new Date("2026-12-23T19:00:00Z"))).toEqual({ date: "2026-12-24", hour: 0 });
});

describe("allowed emails", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("limits sign-in to the list, and to nobody in production without one", () => {
    vi.stubEnv("ALLOWED_EMAILS", "a@example.com, B@example.com");
    expect([isAllowed("b@example.com"), isAllowed("c@example.com")]).toEqual([true, false]);
    vi.stubEnv("ALLOWED_EMAILS", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(isAllowed("a@example.com")).toBe(false);
    vi.stubEnv("ALLOWED_EMAILS", "*");
    expect(isAllowed("anyone@example.com")).toBe(true);
  });
});

describe("alerts", () => {
  const at = (hour: string) => new Date(`2026-12-23T${hour}:00+05:30`);
  const ipo = (o: Partial<Ipo>) => ({ _id: "x-1", name: "X", isDemo: false, status: "open", open: "2026-12-21", close: "2026-12-24", listing: "2026-12-29", allotmentOut: false, pricePaise: 10000, gmpPaise: 1000, listedPricePaise: null, ...o }) as Ipo;
  const kinds = (o: Partial<Ipo>, old?: number | null, when = at("10:00")) => buildAlerts([ipo(o)], new Map(old === undefined ? [] : [["x-1", old]]), when).map((a) => a.kind);
  it("picks out what matters today", () => {
    expect(kinds({})).toEqual([]);
    expect([kinds({ close: "2026-12-23" }), kinds({ close: "2026-12-23" }, undefined, at("17:30"))]).toEqual([["closing"], []]);
    expect(kinds({ open: "2026-12-23" })).toEqual(["opens"]);
    expect([kinds({ status: "closed", allotmentOut: true }), kinds({ status: "listed", allotmentOut: true, listing: "2026-12-23" })]).toEqual([["allotment"], ["listing"]]);
    expect(kinds({ isDemo: true, close: "2026-12-23" })).toEqual([]);
  });
  it("reports only big GMP moves from a known value", () => {
    expect([kinds({}, 500), kinds({}, 501), kinds({}, null), kinds({ gmpPaise: null }, 500), kinds({ gmpPaise: -100 }, 500)]).toEqual([["gmp"], [], [], [], ["gmp"]]);
  });
});
