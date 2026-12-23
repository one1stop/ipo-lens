import { istNow, percent, rupees } from "./format";
import { gainPercent } from "./ipos";
import type { Ipo } from "./types";

export interface Alert {
  /** Stays the same all day, so "seen" can be remembered. */
  id: string;
  kind: "closing" | "allotment" | "listing" | "gmp" | "opens";
  label: string;
  title: string;
  text: string;
  href: string;
}
const KINDS: Record<Alert["kind"], string> = { closing: "Last day", allotment: "Allotment out", listing: "Listing today", gmp: "Big GMP change", opens: "Opens today" };
/** A GMP move since yesterday counts as big from this share of the issue price. */
export const BIG_MOVE_PERCENT = 5;

/** Everything worth knowing today. `before` holds the GMP when the day began. */
export function buildAlerts(ipos: Ipo[], before: Map<string, number | null>, now = new Date()): Alert[] {
  const { date: today, hour } = istNow(now);
  const alerts: Alert[] = [];
  for (const ipo of ipos) {
    if (ipo.isDemo) continue;
    const add = (kind: Alert["kind"], text: string, href = `/ipo/${ipo._id}`, extra = "") =>
      alerts.push({ id: `${today}:${kind}:${ipo._id}${extra}`, kind, label: KINDS[kind], title: ipo.name, text, href });
    const gmp = ipo.gmpPaise === null ? "GMP isn't quoted." : `GMP is ${rupees(ipo.gmpPaise)} (${percent(gainPercent(ipo), true)}).`;
    if (ipo.status === "open" && ipo.close === today && hour < 17) add("closing", `Last day to apply. ${gmp}`);
    if (ipo.status !== "listed" && ipo.open === today && hour < 17) add("opens", `Bidding opens today at ${rupees(ipo.pricePaise)}. ${gmp}`);
    if (ipo.status === "closed" && ipo.allotmentOut) add("allotment", "Check each family PAN.", `/allotment?ipo=${ipo._id}`);
    if (ipo.listing === today) {
      add("listing", ipo.listedPricePaise ? `Listed at ${rupees(ipo.listedPricePaise)} against an issue price of ${rupees(ipo.pricePaise)}.` : `Issue price ${rupees(ipo.pricePaise)}. ${gmp}`);
    }
    const old = before.get(ipo._id);
    if (ipo.status !== "listed" && ipo.gmpPaise !== null && ipo.pricePaise && old !== null && old !== undefined) {
      const move = ipo.gmpPaise - old;
      if ((Math.abs(move) / ipo.pricePaise) * 100 >= BIG_MOVE_PERCENT) add("gmp", `${move > 0 ? "Up" : "Down"} ${rupees(Math.abs(move))} since yesterday, from ${rupees(old)} to ${rupees(ipo.gmpPaise)}.`, undefined, move > 0 ? ":up" : ":down");
    }
  }
  const order = Object.keys(KINDS);
  return alerts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.title.localeCompare(b.title));
}
