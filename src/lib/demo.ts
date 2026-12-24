import { collections } from "./db";
import { istNow } from "./format";
import type { Ipo, Reading } from "./types";

export const DEMO_ID = "demo-industries";

/** One invented IPO, labelled DEMO everywhere, that shows the sections the live feed cannot fill yet. */
export async function seedDemo(now = new Date()) {
  const dayAt = (offset: number) => istNow(new Date(now.getTime() + offset * 86_400_000)).date;
  const c = await collections();
  const ipo: Ipo = {
    _id: DEMO_ID, name: "Demo Industries", type: "Mainboard", exchange: null, status: "open", allotmentOut: false,
    pricePaise: 20_000, lotSize: 75, issueSizePaise: 600 * 1e9, peRatio: 24.5, hasAnchor: true,
    open: dayAt(-1), close: dayAt(1), allotment: dayAt(2), listing: dayAt(5),
    subscriptionTimes: 4.22, categories: { qib: 2.1, nii: 6.4, bnii: 7, snii: 5.2, retail: 6.3 }, gmpPaise: 4000, gmpHighPaise: 4600, listedPricePaise: null, sourceUpdatedLabel: null, isDemo: true,
    source: { name: "Demo data", url: "", fetchedAt: now },
    details: {
      source: { name: "Demo data", url: "", fetchedAt: now }, promoterHolding: { before: "72%", after: "58%" }, documents: [],
      kpis: [{ label: "ROE", value: "18.4%" }, { label: "Debt/Equity", value: "0.31" }],
      registrar: "Demo Registrar", faceValuePaise: 1000, priceLowPaise: 19_000, freshIssuePaise: 400 * 1e9, ofsPaise: 200 * 1e9, leadManagers: ["Demo Capital"],
      sellers: [{ name: "Demo Promoter", shares: 7_000_000 }, { name: "Demo Growth Fund", shares: 3_000_000 }],
      reservation: [{ category: "QIB", shares: 15_000_000 }, { category: "bNII (above ₹10 lakh)", shares: 3_000_000 }, { category: "sNII (₹2 to 10 lakh)", shares: 1_500_000 }, { category: "Retail", shares: 10_500_000 }],
      bids: {
        at: now, totalApplications: 710_000, retailApplications: null,
        offered: { qib: 15_000_000, nii: 4_500_000, bnii: 3_000_000, snii: 1_500_000, retail: 10_500_000, others: 0 },
        bid: { qib: 31_500_000, nii: 28_800_000, bnii: 21_000_000, snii: 7_800_000, retail: 66_150_000, others: 0 },
      },
      financials: [
        { period: "FY26", incomePaise: 1240 * 1e9, patPaise: 112 * 1e9 },
        { period: "FY25", incomePaise: 1010 * 1e9, patPaise: 84 * 1e9 },
      ],
    },
  };
  const readings = (values: number[]): Reading[] => values.map((value, i) => ({
    ipoId: DEMO_ID, value, at: new Date(now.getTime() - (values.length - 1 - i) * 86_400_000), source: "Demo data", entryMethod: "demo",
  }));
  await Promise.all([c.gmp.deleteMany({ ipoId: DEMO_ID }), c.subscription.deleteMany({ ipoId: DEMO_ID })]);
  await Promise.all([
    c.ipos.replaceOne({ _id: DEMO_ID }, ipo, { upsert: true }),
    c.gmp.insertMany(readings([2500, 3000, 4600, 4200, 4000])),
    c.subscription.insertMany(readings([1.1, 4.22])),
  ]);
}

export async function removeDemo() {
  const c = await collections();
  await Promise.all([c.ipos.deleteOne({ _id: DEMO_ID }), c.gmp.deleteMany({ ipoId: DEMO_ID }), c.subscription.deleteMany({ ipoId: DEMO_ID })]);
}
