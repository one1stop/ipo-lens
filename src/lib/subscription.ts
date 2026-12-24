import { RULES, isTrust, retailApplications, sizes } from "./allotment";
import type { Bids, Categories, Ipo } from "./types";

const KEYS = ["qib", "nii", "bnii", "snii", "retail"] as const;
type Input = Pick<Ipo, "categories" | "categoriesAt" | "details">;

/**
 * The newest bid book we can show. Shares on offer don't change, so when the live "times"
 * feed is newer than the last full count, shares bid = times x shares offered.
 */
export function currentBids({ categories, categoriesAt, details }: Input): { at: Date; bids: Bids; live: boolean } | null {
  const bids = details?.bids;
  if (!bids) return null;
  if (!categories || !categoriesAt || categoriesAt <= bids.at) return { at: bids.at, bids, live: false };
  const bid = { ...bids.bid };
  for (const k of KEYS) {
    const [t, offered] = [categories[k], bids.offered[k]];
    if (t !== null && offered) bid[k] = Math.round(t * offered);
  }
  return { at: categoriesAt, bids: { ...bids, bid }, live: true };
}

export interface ShareRow {
  key: keyof Categories | "others" | "total";
  offered: number;
  applied: number;
  times: number;
}

export function shareRows(b: Bids): ShareRow[] {
  const row = (key: ShareRow["key"], offered: number | null, applied: number | null): ShareRow[] =>
    offered ? [{ key, offered, applied: applied ?? 0, times: (applied ?? 0) / offered }] : [];
  const total = (side: Bids["offered"]) => (side.qib ?? 0) + (side.nii ?? 0) + (side.retail ?? 0) + side.others;
  return [...[...KEYS, "others" as const].flatMap((k) => row(k, b.offered[k], b.bid[k])), ...row("total", total(b.offered), total(b.bid))];
}

export interface ApplicationRow {
  category: "bNII" | "sNII" | "Retail" | "Individual";
  /** Applications that can each get the minimum allotment. */
  reserved: number;
  /** Fewest applications that fit the published figures. Null when only an upper limit is known. */
  least: number | null;
  most: number;
}

/**
 * Applications by category. Only the total is published, so these are worked out: each NII bid
 * has a minimum size, which caps the number of NII applications, and the rest are retail.
 */
export function applicationRows(ipo: Input & Pick<Ipo, "name" | "type" | "pricePaise" | "lotSize">): ApplicationRow[] {
  const now = currentBids(ipo)?.bids, counted = ipo.details?.bids;
  const { lotSize: lot } = ipo;
  if (!now || !counted || !lot || isTrust(ipo.name)) return [];
  const size = Object.fromEntries(sizes(ipo).map((s) => [s.category, s]));
  if (!size.sNII || !size.bNII) return [];
  const rows: ApplicationRow[] = [];
  const retail = ipo.type === "SME" ? null : retailApplications(counted, lot, size.sNII.applyShares, size.bNII.applyShares);
  if (ipo.type === "SME" && now.offered.retail) {
    // Individual investors apply for exactly the minimum, so shares give the count directly.
    const min = lot * RULES.smeIndividualLots;
    const applied = Math.round((now.bid.retail ?? 0) / min);
    rows.push({ category: "Individual", reserved: Math.floor(now.offered.retail / min), least: applied, most: applied });
  }
  if (now.offered.retail && retail) {
    // The application total belongs to the older count, so grow it in step with the bids.
    const growth = Math.max(1, now.bid.retail! / counted.bid.retail!);
    rows.push({ category: "Retail", reserved: Math.floor(now.offered.retail / lot), least: Math.round(retail.least * growth), most: Math.round(retail.most * growth) });
  }
  for (const [category, key] of [["sNII", "snii"], ["bNII", "bnii"]] as const) {
    const offered = now.offered[key];
    if (offered) rows.push({ category, reserved: Math.floor(offered / size[category]!.winShares), least: null, most: Math.floor((now.bid[key] ?? 0) / size[category]!.applyShares) });
  }
  return rows;
}

/** 5,000 stays as it is; larger numbers become "56.3 L" (lakh) or "35 Cr" (crore). */
export function compact(n: number): string {
  if (n < 1e5) return n.toLocaleString("en-IN");
  // 99.95 lakh and up would round to "100 L".
  const crore = n >= 99.95e5;
  const v = n / (crore ? 1e7 : 1e5);
  return `${v.toLocaleString("en-IN", { maximumFractionDigits: crore && v < 10 ? 2 : 1 })} ${crore ? "Cr" : "L"}`;
}

const middle = (least: number, most: number) => Math.round((least + most) / 2);

/** "≤ 33,600" for an upper limit, "9,234" when exact, "~8.1 L" for the middle of a range. */
export function appliedText({ least, most }: Pick<ApplicationRow, "least" | "most">): string {
  if (least === null) return most ? `≤ ${compact(most)}` : "0";
  return least === most ? compact(most) : `~${compact(middle(least, most))}`;
}

export function appliedTimesText({ least, most, reserved }: ApplicationRow): string {
  if (!reserved) return "–";
  const f = (n: number) => `${(n / reserved).toFixed(1)}x`;
  if (least === null) return most ? `≤ ${f(most)}` : "0x";
  return least === most ? f(most) : `~${f(middle(least, most))}`;
}

/** How far the true count can be from the "~" figure, in whole percent. */
export const margin = ({ least, most }: Pick<ApplicationRow, "least" | "most">) =>
  least === null || !most ? 0 : Math.ceil(((most - least) / (most + least)) * 100);
