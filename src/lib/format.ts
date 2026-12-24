const NONE = "–";

export function rupees(paise: number | null, digits?: number): string {
  if (paise === null) return NONE;
  const d = digits ?? (paise % 100 === 0 ? 0 : 2);
  const text = Math.abs(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
  return `${paise < 0 ? "−" : ""}₹${text}`;
}

export function crore(paise: number | null): string {
  if (paise === null) return NONE;
  return `₹${(paise / 1e9).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`;
}

export function percent(value: number | null, signed = false): string {
  if (value === null) return NONE;
  const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

/** "₹600", or "₹590 to ₹610" when the two ends differ. */
export function rupeeRange(low: number, high: number): string {
  const [a, b] = [rupees(Math.round(low / 100) * 100), rupees(Math.round(high / 100) * 100)];
  return a === b ? a : `${a} to ${b}`;
}

export const times = (v: number | null) => (v === null ? NONE : `${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}x`);
export const count = (v: number | null) => (v === null ? NONE : v.toLocaleString("en-IN"));

/** Formats a YYYY-MM-DD date without shifting time zones. */
export function day(iso: string | null, withYear = false): string {
  if (!iso) return NONE;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", timeZone: "UTC", ...(withYear && { year: "numeric" }),
  });
}

/** "22 to 24 Dec 2026", or "30 Dec to 1 Jan 2027" across months. */
export function dayRange(from: string | null, to: string | null): string {
  if (!from || !to) return from || to ? day(from ?? to, true) : NONE;
  if (from === to) return day(to, true);
  return `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : day(from)} to ${day(to, true)}`;
}

/** "₹134 to ₹142", or one price when the lower end is not known. */
export const priceBand = (low: number | null | undefined, high: number | null) =>
  low && high && low < high ? `${rupees(low)} to ${rupees(high)}` : rupees(high);

export function istDateTime(date: Date): string {
  const text = date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return `${text} IST`;
}

/** Current date and hour in IST. */
export function istNow(now = new Date()): { date: string; hour: number } {
  const iso = new Date(now.getTime() + 5.5 * 3600_000).toISOString();
  return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)) };
}
