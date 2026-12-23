import type { Bids, Categories, Ipo } from "./types";

/**
 * Lottery rules used here, checked 23 Dec 2026 against the "Max Allottees" and lot
 * tables published for current IPOs. Check SEBI's ICDR rules again before relying on them.
 */
export const RULES = {
  niiAbovePaise: 2_00_000 * 100,
  bniiAbovePaise: 10_00_000 * 100,
  smeIndividualLots: 2,
};

export interface Chance {
  category: "Retail" | "Individual" | "sNII" | "bNII";
  /** Most applicants who can each get the minimum allotment. */
  winners: number;
  low: number;
  /** Null when only a lower limit can be worked out. */
  high: number | null;
}

/** Smallest whole-lot quantity worth more than the limit. */
export const sharesAbove = (limitPaise: number, pricePaise: number, lot: number) => (Math.floor(limitPaise / (pricePaise * lot)) + 1) * lot;

const cap = (v: number) => Math.min(1, v);

export interface Size {
  category: Chance["category"];
  /** Shares in the smallest application. */
  applyShares: number;
  /** Shares each winner gets when the category is oversubscribed. */
  winShares: number;
}

/** InvITs and REITs are trusts with their own allotment rules, not covered here. */
export const isTrust = (name: string) => /\b(InvIT|REIT)\b/i.test(name);

/** Smallest application and allotment in each lottery category. SME NII is not covered. */
export function sizes({ type, pricePaise: price, lotSize: lot }: Pick<Ipo, "type" | "pricePaise" | "lotSize">): Size[] {
  if (!price || !lot) return [];
  if (type === "SME") {
    const shares = lot * RULES.smeIndividualLots;
    return [{ category: "Individual", applyShares: shares, winShares: shares }];
  }
  const snii = sharesAbove(RULES.niiAbovePaise, price, lot);
  return [
    { category: "Retail", applyShares: lot, winShares: lot },
    { category: "sNII", applyShares: snii, winShares: snii },
    { category: "bNII", applyShares: sharesAbove(RULES.bniiAbovePaise, price, lot), winShares: snii },
  ];
}

/** Fewest and most retail applications that fit the published totals. */
function retailApplications(b: Bids, lot: number, sniiMin: number, bniiMin: number): { least: number; most: number } | null {
  if (!b.bid.retail || !(b.totalApplications || b.retailApplications)) return null;
  if (b.retailApplications) return { least: b.retailApplications, most: b.retailApplications };
  const notRetail = (b.bid.snii ?? 0) / sniiMin + (b.bid.bnii ?? 0) / bniiMin + b.bid.others / lot;
  const most = Math.min(b.totalApplications!, b.bid.retail / lot);
  return { most, least: Math.min(most, Math.max(b.totalApplications! - notRetail, b.bid.retail / (sniiMin - lot))) };
}

/** Average lots per retail application in a Mainboard IPO, as a range. */
export function averageRetailLots({ type, pricePaise: price, lotSize: lot, details }: Input): { low: number; high: number } | null {
  const b = details?.bids;
  if (type === "SME" || !b || !price || !lot) return null;
  const apps = retailApplications(b, lot, sharesAbove(RULES.niiAbovePaise, price, lot), sharesAbove(RULES.bniiAbovePaise, price, lot));
  return apps && { low: b.bid.retail! / lot / apps.most, high: b.bid.retail! / lot / apps.least };
}

type Input = Pick<Ipo, "type" | "pricePaise" | "lotSize" | "categories"> & { details?: { bids: NonNullable<Ipo["details"]>["bids"] } };

/**
 * Chance of one valid application winning at the current subscription level.
 *
 * Exact application counts per category are rarely published. What is known is the total
 * count and the shares bid. Every NII bid has a minimum size, which limits how many NII
 * applications there can be; the rest are retail. That gives a range, not one number.
 */
export function chances({ type, pricePaise: price, lotSize: lot, categories, details }: Input): Chance[] {
  const b = details?.bids;
  if (!b || !price || !lot) return [];
  const out: Chance[] = [];
  const timesOf = (key: "retail" | "snii" | "bnii") => categories?.[key] ?? (b.offered[key] ? (b.bid[key] ?? 0) / b.offered[key] : null);

  const retail = b.offered.retail, times = timesOf("retail");
  if (type === "SME") {
    // Individual investors apply for exactly the minimum, so shares bid give the count directly.
    if (retail && times !== null) {
      const chance = times <= 1 ? 1 : 1 / times;
      out.push({ category: "Individual", winners: Math.floor(retail / (lot * RULES.smeIndividualLots)), low: chance, high: chance });
    }
    return out;
  }

  const sniiMin = sharesAbove(RULES.niiAbovePaise, price, lot);
  const bniiMin = sharesAbove(RULES.bniiAbovePaise, price, lot);
  if (retail && times !== null) {
    const winners = Math.floor(retail / lot);
    if (times <= 1) out.push({ category: "Retail", winners, low: 1, high: 1 });
    else {
      let most = (times * retail) / lot; // everyone applied for one lot
      let least: number | null = null;
      const apps = retailApplications(b, lot, sniiMin, bniiMin);
      if (apps) {
        // The count can be older than the live subscription, so grow it in step.
        const growth = Math.max(1, (times * retail) / b.bid.retail!);
        most = Math.min(most, apps.most * growth);
        least = Math.min(most, apps.least * growth);
      }
      out.push({ category: "Retail", winners, low: cap(winners / most), high: least === null ? null : cap(winners / least) });
    }
  }
  // Winners in both NII groups get the sNII minimum, whatever they applied for.
  for (const [category, key, min] of [["sNII", "snii", sniiMin], ["bNII", "bnii", bniiMin]] as const) {
    const shares = b.offered[key], t = timesOf(key);
    if (!shares || t === null) continue;
    const winners = Math.floor(shares / sniiMin);
    out.push(t <= 1 ? { category, winners, low: 1, high: 1 } : { category, winners, low: cap(winners / ((t * shares) / min)), high: null });
  }
  return out;
}

/** Chances if every category ended up with `factor` times today's bids. */
export function chancesIfBidsGrow(ipo: Input, factor: number): Chance[] {
  const b = ipo.details?.bids;
  const grow = (key: keyof Categories) => {
    const times = ipo.categories?.[key] ?? (b?.offered[key] ? (b.bid[key] ?? 0) / b.offered[key] : null);
    return times === null ? null : times * factor;
  };
  return chances({ ...ipo, categories: { qib: grow("qib"), nii: grow("nii"), bnii: grow("bnii"), snii: grow("snii"), retail: grow("retail") } });
}

export function chanceText({ low, high }: Pick<Chance, "low" | "high">): string {
  if (low >= 0.995) return "Near certain";
  const f = (v: number) => (v * 100 < 10 ? (v * 100).toFixed(1).replace(/\.0$/, "") : String(Math.round(v * 100)));
  if (high === null) return `${f(low)}% or more`;
  return f(low) === f(high) ? `${f(low)}%` : `${f(low)}–${f(high)}%`;
}

/** Chance that at least one of k separate applications wins. An approximation. */
export const anyOf = (chance: number, k: number) => 1 - (1 - chance) ** k;
