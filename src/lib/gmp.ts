const STEPS = [100, 50, 25, 10, 5]; // paise

/**
 * Works out the current GMP from a % rounded to two decimals, using the coarsest
 * usual price step that reproduces it. Returns null for 0 because the feed sends
 * 0.00 when there is no quote, so a real zero cannot be told apart.
 */
export function deriveGmpPaise(percent: number | null, pricePaise: number | null): number | null {
  if (!percent || !pricePaise) return null;
  const raw = (percent * pricePaise) / 100;
  for (const step of STEPS) {
    const value = Math.round(raw / step) * step;
    if (Math.abs((value / pricePaise) * 100 - percent) <= 0.0051) return value;
  }
  return Math.round(raw);
}

export interface GmpKpis {
  listingPaise: number;
  gainPercent: number;
  profitPerLotPaise: number | null;
}

/** Before tax and charges. Null when GMP or price is unknown. */
export function gmpKpis(gmpPaise: number | null, pricePaise: number | null, lotSize: number | null): GmpKpis | null {
  if (gmpPaise === null || !pricePaise) return null;
  return {
    listingPaise: pricePaise + gmpPaise,
    gainPercent: (gmpPaise / pricePaise) * 100,
    profitPerLotPaise: lotSize === null ? null : gmpPaise * lotSize,
  };
}

export interface Outcome {
  gmpPercent: number;
  listedPercent: number;
  /** Listing gain minus the gain GMP suggested, in percentage points. */
  miss: number;
  directionRight: boolean;
}

/** Compares the last GMP before listing with the actual listing price. */
export function outcome(gmpPaise: number | null, pricePaise: number | null, listedPaise: number | null): Outcome | null {
  if (gmpPaise === null || !pricePaise || !listedPaise) return null;
  const gmpPercent = (gmpPaise / pricePaise) * 100;
  const listedPercent = (listedPaise / pricePaise - 1) * 100;
  return { gmpPercent, listedPercent, miss: listedPercent - gmpPercent, directionRight: Math.sign(gmpPaise) === Math.sign(listedPaise - pricePaise) };
}

export function accuracy(outcomes: Outcome[]): { count: number; averageMiss: number; right: number } | null {
  if (!outcomes.length) return null;
  return {
    count: outcomes.length,
    averageMiss: outcomes.reduce((sum, o) => sum + Math.abs(o.miss), 0) / outcomes.length,
    right: outcomes.filter((o) => o.directionRight).length,
  };
}
