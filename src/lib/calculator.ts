import { anyOf } from "./allotment";

export interface PlanInput {
  accounts: number;
  applyShares: number;
  winShares: number;
  pricePaise: number;
  gmpPaise: number | null;
  /** Chance for one application. Null low: unknown. Null high: only a lower limit is known. */
  low: number | null;
  high: number | null;
}
export interface Range { low: number; high: number | null }
export interface Plan {
  blockedPaise: number;
  /** Profit from one allotment, before tax and charges. */
  winProfitPaise: number | null;
  /** Chance that at least one account wins. */
  any: Range | null;
  /** Average number of allotments. */
  wins: Range | null;
  /** Average total profit across many such IPOs. */
  profitPaise: Range | null;
}

/** One smallest-size application from each account. */
export function plan({ accounts, applyShares, winShares, pricePaise, gmpPaise, low, high }: PlanInput): Plan {
  const winProfitPaise = gmpPaise === null ? null : gmpPaise * winShares;
  const each = (f: (p: number) => number): Range | null => (low === null ? null : { low: f(low), high: high === null ? null : f(high) });
  const wins = each((p) => p * accounts);
  let profitPaise: Range | null = null;
  if (wins && winProfitPaise !== null) {
    const a = wins.low * winProfitPaise, b = wins.high === null ? null : wins.high * winProfitPaise;
    if (b !== null) profitPaise = { low: Math.min(a, b), high: Math.max(a, b) };
    else if (winProfitPaise >= 0) profitPaise = { low: a, high: null }; // a loss would have no known limit
  }
  return { blockedPaise: accounts * applyShares * pricePaise, winProfitPaise, any: each((p) => anyOf(p, accounts)), wins, profitPaise };
}
