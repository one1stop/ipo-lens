import { z } from "zod";
import { FeedError, clean, fetchText, pause } from "./fetching";
import { deriveGmpPaise } from "./gmp";
import { istNow } from "./format";
import type { Categories, Ipo, IpoStatus } from "./types";

/**
 * Adapter for InvestorGain's undocumented report feed. The site no longer displays
 * GMP; the value comes from a hidden % field and may disappear without notice.
 */
export const SOURCE_NAME = "InvestorGain";
export const SOURCE_URL = "https://www.investorgain.com/report/ipo-gmp-live/331/";
const FEED = "https://webnodejs.investorgain.com/cloud/v2/report/data-read";
const GMP_REPORT = 331;
const SUBSCRIPTION_REPORT = 333;

const cell = z.union([z.string(), z.number()]).nullish();
const rowSchema = z.object({
  "~ipo_name": z.string().min(1),
  "~ipo_status1": z.string(),
  "~ipo_category1": z.string(),
  "~gmp_percent_calc": cell,
  "~max_gmp1": cell,
  "~urlrewrite_folder_name": z.string(),
  "Price (₹)": cell,
  Name: cell, Sub: cell, Lot: cell, "IPO Size": cell, "~P/E": cell, Anchor: cell, "Updated-On": cell,
  "~Srt_Open": cell, "~Srt_Close": cell, "~Srt_BoA_Dt": cell, "~Str_Listing": cell,
});
export type FeedRow = z.input<typeof rowSchema>;

function num(value: unknown): number | null {
  const text = clean(value)?.replace(/[₹,%x\s]|Cr\.?$/gi, "");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

const scaled = (n: number | null, by: number) => (n === null ? null : Math.round(n * by));
const date = (value: unknown) => {
  const text = clean(value);
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
};

function statusOf(code: string): IpoStatus | null {
  if (code === "U") return "upcoming";
  if (code === "O" || code === "CT") return "open"; // CT = closes today
  if (code === "C") return "closed";
  return code.startsWith("L") ? "listed" : null;
}

export function parseRow(input: unknown, fetchedAt: Date): Ipo | null {
  const row = rowSchema.parse(input);
  const status = statusOf(row["~ipo_status1"].trim());
  const path = row["~urlrewrite_folder_name"].match(/^\/gmp\/([a-z0-9-]+)\/(\d+)\/?$/);
  if (!status || !path) return null;
  const label = clean(row.Name) ?? "";
  const pricePaise = scaled(num(row["Price (₹)"]), 100) || null;
  const listed = label.match(/L@([\d,.]+)/)?.[1];
  const anchor = clean(row.Anchor);
  return {
    _id: `${path[1]}-${path[2]}`,
    name: clean(row["~ipo_name"]) ?? row["~ipo_name"],
    type: row["~ipo_category1"] === "SME" ? "SME" : "Mainboard",
    exchange: label.match(/\b(NSE|BSE) SME/)?.[0] ?? null,
    status,
    allotmentOut: /Allotted/i.test(label) || status === "listed",
    pricePaise,
    lotSize: num(row.Lot) || null,
    issueSizePaise: scaled(num(row["IPO Size"]), 1e9) || null,
    peRatio: num(row["~P/E"]) || null,
    hasAnchor: anchor === "✅" ? true : anchor === "❌" ? false : null,
    open: date(row["~Srt_Open"]),
    close: date(row["~Srt_Close"]),
    allotment: date(row["~Srt_BoA_Dt"]),
    listing: date(row["~Str_Listing"]),
    subscriptionTimes: num(row.Sub),
    gmpPaise: deriveGmpPaise(num(row["~gmp_percent_calc"]), pricePaise),
    gmpHighPaise: scaled(num(row["~max_gmp1"]), 100) || null,
    listedPricePaise: listed ? scaled(num(listed), 100) : null,
    sourceUpdatedLabel: clean(row["Updated-On"]),
    isDemo: false,
    source: { name: SOURCE_NAME, url: `https://www.investorgain.com${row["~urlrewrite_folder_name"]}`, fetchedAt },
  };
}

export function feedUrl(page: number, now: Date, report = GMP_REPORT): string {
  const [year = 0, month = 0] = istNow(now).date.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  const fy = `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
  // v is a 15-minute time block, as sent by the site's own page. Without it the feed can return old data.
  return `${FEED}/${report}/${page}/${month}/${year}/${fy}/0/all?search=&v=${Math.floor(now.getTime() / 900_000)}`;
}

async function fetchRows(report: number, now: Date, fetcher: typeof fetch): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    if (page > 1) await pause();
    const body = await fetchText(feedUrl(page, now, report), fetcher);
    let data: { reportTableData?: unknown; totalPages?: unknown };
    try {
      data = JSON.parse(body);
    } catch {
      throw new FeedError("The source did not return JSON", /captcha|challenge/i.test(body));
    }
    if (!Array.isArray(data?.reportTableData) || data.reportTableData.length === 0) {
      throw new FeedError("The source returned no IPO records");
    }
    rows.push(...data.reportTableData);
    pages = Math.min(Number(data.totalPages) || 1, 5);
  }
  return rows;
}

export async function fetchIpos(now = new Date(), fetcher: typeof fetch = fetch): Promise<Ipo[]> {
  const rows = await fetchRows(GMP_REPORT, now, fetcher);
  const ipos: Ipo[] = [];
  let bad = 0;
  for (const row of rows) {
    try {
      const ipo = parseRow(row, now);
      if (ipo) ipos.push(ipo);
      else bad++;
    } catch {
      bad++;
    }
  }
  if (bad > rows.length / 2) throw new FeedError("The feed format has changed; most records could not be read");
  if (bad) console.warn(`[investorgain] skipped ${bad} of ${rows.length} records`);
  return ipos;
}

const categoryRow = z.object({ Total: cell, "~id": z.coerce.string().regex(/^\d+$/), QIB: cell, NII: cell, BHNI: cell, SHNI: cell, RII: cell });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Reads "35.63 24th Dec 15:25" (IST, no year) as the latest such moment that is not in the future. */
export function bidTime(total: unknown, now: Date): Date | null {
  const m = clean(total)?.match(/(\d{1,2})(?:st|nd|rd|th) ([A-Z][a-z]{2})[a-z]* (\d{1,2}:\d{2})$/);
  const month = MONTHS.indexOf(m?.[2] ?? "") + 1;
  if (!m || !month) return null;
  const year = Number(istNow(now).date.slice(0, 4));
  for (const y of [year, year - 1]) {
    const at = new Date(`${y}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}T${m[3]!.padStart(5, "0")}:00+05:30`);
    if (at.getTime() <= now.getTime() + 3600_000) return at;
  }
  return null;
}

/** The overall times comes from this feed too, as the GMP feed can be one update behind. */
export interface LiveBids { categories: Categories; categoriesAt?: Date; subscriptionTimes?: number }

/** Live times subscribed by category, keyed by InvestorGain's IPO id. */
export async function fetchCategories(now = new Date(), fetcher: typeof fetch = fetch): Promise<Map<string, LiveBids>> {
  const parsed = (await fetchRows(SUBSCRIPTION_REPORT, now, fetcher)).map((row) => categoryRow.safeParse(row));
  const good = parsed.flatMap((p) => (p.success ? [p.data] : []));
  if (good.length < parsed.length / 2) throw new FeedError("The subscription feed format has changed");
  return new Map(good.map((r) => {
    const total = num(clean(r.Total)?.split(" ")[0]), at = bidTime(r.Total, now);
    return [r["~id"], {
      categories: { qib: num(r.QIB), nii: num(r.NII), bnii: num(r.BHNI), snii: num(r.SHNI), retail: num(r.RII) },
      ...(at && { categoriesAt: at }), ...(at && total !== null && { subscriptionTimes: total }),
    }];
  }));
}
