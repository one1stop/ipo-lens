import { z } from "zod";
import { collections } from "./db";
import { istNow } from "./format";
import type { Ipo, IpoStatus, Reading } from "./types";

export const filterSchema = z.object({
  tab: z.enum(["open", "upcoming", "closed", "listed"]).catch("open"),
  type: z.enum(["all", "mainboard", "sme"]).catch("all"),
  sort: z.enum(["date", "gmp", "subscription"]).catch("date"),
  q: z.string().trim().max(60).catch(""),
});
export type Filters = z.infer<typeof filterSchema>;

// The list needs only the bid book from the details.
const LIST_FIELDS = Object.fromEntries(
  ["sellers", "financials", "kpis", "reservation", "leadManagers", "documents"].map((k) => [`details.${k}`, 0]),
);

/** Moves a status forward by date when the feed has not been refreshed. Bidding ends at 5 PM IST. */
export function effectiveStatus(ipo: Pick<Ipo, "status" | "close">, now = new Date()): IpoStatus {
  if (ipo.status !== "open" && ipo.status !== "upcoming") return ipo.status;
  const t = istNow(now);
  if (ipo.close && (ipo.close < t.date || (ipo.close === t.date && t.hour >= 17))) return "closed";
  return ipo.status;
}

export const gainPercent = (i: Pick<Ipo, "gmpPaise" | "pricePaise">) =>
  i.gmpPaise === null || !i.pricePaise ? null : (i.gmpPaise / i.pricePaise) * 100;

export function selectIpos(all: Ipo[], f: Filters): Ipo[] {
  const q = f.q.toLowerCase();
  const desc = (get: (i: Ipo) => number | null) => (a: Ipo, b: Ipo) => (get(b) ?? -Infinity) - (get(a) ?? -Infinity) || 0;
  const byDate = (a: Ipo, b: Ipo) => {
    const [x, y] = [a.close ?? "9999", b.close ?? "9999"];
    return f.tab === "open" || f.tab === "upcoming" ? x.localeCompare(y) : y.localeCompare(x);
  };
  const sort = { date: byDate, gmp: desc(gainPercent), subscription: desc((i) => i.subscriptionTimes) }[f.sort];
  return all
    // A search looks through every tab.
    .filter((i) => (q ? i.name.toLowerCase().includes(q) : i.status === f.tab))
    .filter((i) => f.type === "all" || i.type.toLowerCase() === f.type)
    .sort(sort);
}

/** An admin's correction wins over the feed. */
const corrected = (i: Ipo): Ipo => (i.manualGmp ? { ...i, gmpPaise: i.manualGmp.paise, gmpByHand: true } : i);

export async function loadIpos(): Promise<Ipo[]> {
  const { ipos } = await collections();
  const rows = await ipos.find({}, { projection: LIST_FIELDS }).sort({ close: -1 }).limit(500).toArray();
  return rows.map((i) => ({ ...corrected(i), status: effectiveStatus(i) }));
}

/** The GMP in force when the current IST day began, by IPO. */
export async function loadPreviousGmp(ids: string[], now = new Date()): Promise<Map<string, number | null>> {
  const { gmp } = await collections();
  const rows = await gmp.aggregate<{ _id: string; value: number | null }>([
    { $match: { ipoId: { $in: ids }, at: { $lt: new Date(`${istNow(now).date}T00:00:00+05:30`) } } },
    { $sort: { ipoId: 1, at: 1 } },
    { $group: { _id: "$ipoId", value: { $last: "$value" } } },
  ]).toArray();
  return new Map(rows.map((r) => [r._id, r.value]));
}

export async function loadIpo(slug: string): Promise<{ ipo: Ipo; gmp: Reading[]; subscription: Reading[] } | null> {
  const c = await collections();
  const [ipo, gmp, subscription] = await Promise.all([
    c.ipos.findOne({ _id: slug }),
    c.gmp.find({ ipoId: slug }).sort({ at: -1 }).limit(300).toArray(),
    c.subscription.find({ ipoId: slug }).sort({ at: -1 }).limit(300).toArray(),
  ]);
  return ipo && { ipo: { ...corrected(ipo), status: effectiveStatus(ipo) }, gmp: gmp.reverse(), subscription: subscription.reverse() };
}
