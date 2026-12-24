import { FeedError, clean, fetchText } from "./fetching";
import { istNow } from "./format";
import type { Bids, Categories, IpoDetails } from "./types";

/**
 * Adapter for Chittorgarh's public IPO pages: reservation, applications, sellers and
 * financials. Its terms do not allow public or commercial reuse without written
 * permission, so this is for private use only.
 */
export const DETAILS_NAME = "Chittorgarh";
const SITE = "https://www.chittorgarh.com";

/** Matches IPO slugs to page addresses, using one report that covers the whole year. */
export async function fetchCatalogue(now: Date, fetcher: typeof fetch = fetch): Promise<Map<string, { url: string; open: string | null }>> {
  const [year = 0, month = 0] = istNow(now).date.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  const body = await fetchText(
    `https://webnodejs.chittorgarh.com/cloud/report/data-read/161/1/${month}/${year}/${start}-${String((start + 1) % 100).padStart(2, "0")}/0/all/0`, fetcher);
  let rows: unknown;
  try {
    rows = JSON.parse(body).reportTableData;
  } catch {
    throw new FeedError("The IPO list was not JSON", /captcha|challenge/i.test(body));
  }
  if (!Array.isArray(rows) || !rows.length) throw new FeedError("The IPO list was empty");
  const found = new Map<string, { url: string; open: string | null }>();
  for (const r of rows as Record<string, unknown>[]) {
    const slug = String(r?.["~urlrewrite_folder_name"] ?? ""), id = String(r?.["~id"] ?? "");
    if (!/^[a-z0-9-]+$/.test(slug) || !/^\d+$/.test(id)) continue;
    found.set(slug, { url: `${SITE}/ipo/${slug}/${id}/`, open: String(r["~issue_open_date_plan"] ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null });
  }
  if (!found.size) throw new FeedError("The IPO list format has changed");
  return found;
}

/** Joins the JSON that Next.js embeds in the page. */
function payload(html: string): string {
  let out = "";
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out += JSON.parse(m[1]!);
    } catch { /* skip a damaged chunk */ }
  }
  return out;
}

/** Finds the innermost JSON object that contains `key`. */
function objectWith(text: string, key: string): Record<string, unknown> | null {
  const at = text.indexOf(`"${key}":`);
  for (let start = text.lastIndexOf("{", at), tries = 0; at >= 0 && start >= 0 && tries < 50; start = text.lastIndexOf("{", start - 1), tries++) {
    let depth = 0, quoted = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === "\\") i++;
        else if (ch === '"') quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        if (i > at) {
          try {
            return JSON.parse(text.slice(start, i + 1));
          } catch { /* not a complete object; try further out */ }
        }
        break;
      }
    }
    if (start === 0) break;
  }
  return null;
}

function tables(html: string): string[][][] {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map(([t]) =>
    [...t.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([r]) => [...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => clean(c[1]) ?? "")));
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(/[₹,%\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}
const positive = (v: unknown) => num(v) || null;
const paise = (v: unknown, unit = 1) => {
  const n = num(v);
  return n === null ? null : Math.round(n * unit * 100);
};
const CRORE = 1e7;

/** "Dec 23, 2026 11:04" is IST. */
function istDate(value: unknown): Date | null {
  const m = String(value ?? "").match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) (\d{1,2}:\d{2})$/);
  const date = m && new Date(`${m[1]} ${m[2]}, ${m[3]} ${m[4]} GMT+0530`);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function parseBids(o: Record<string, unknown> | null): Bids | null {
  const at = istDate(o?.bid_date);
  if (!o || !at) return null;
  const side = (kind: "offered" | "shares_bid_for"): Categories & { others: number } => ({
    qib: num(o[`qib_${kind}`]), nii: num(o[`nii_${kind}`]), bnii: num(o[`nii_${kind}_big`]), snii: num(o[`nii_${kind}_small`]), retail: num(o[`rii_${kind}`]),
    others: (num(o[`emp_${kind}`]) ?? 0) + (num(o[`other_${kind}`]) ?? 0),
  });
  return { at, offered: side("offered"), bid: side("shares_bid_for"), totalApplications: positive(o.total_application), retailApplications: positive(o.rii_by_application) };
}

const RESERVED: [string, string][] = [
  ["Anchor", "shares_offered_anchor_investor"], ["QIB (without anchor)", "shares_offered_qib_ex_anchor"], ["bNII (above ₹10 lakh)", "shares_offered_big_nii"],
  ["sNII (₹2 to 10 lakh)", "shares_offered_small_nii"], ["Retail", "shares_offered_rii"], ["Employees", "shares_offered_emp"],
  ["Others", "shares_offered_others"], ["Market maker", "shares_offered_market_maker"],
];

export function parseDetails(html: string, url: string, fetchedAt: Date): IpoDetails {
  if (/security verification|<title>Just a moment/i.test(html)) throw new FeedError("The source asked for a bot check", true);
  const data = payload(html);
  const issue = objectWith(data, "shares_offered_rii");
  if (!issue) throw new FeedError("The IPO page format has changed");
  const all = tables(html);
  const table = (test: (head: string[]) => boolean) => all.find((t) => t[0] && test(t[0]));

  const sellers = (table((h) => h[0] === "Name" && /Shares Offered/.test(h[2] ?? "")) ?? []).slice(1)
    .flatMap((r) => (r[0] && r[0] !== "Total" && positive(r[2]) ? [{ name: r[0], shares: num(r[2])! }] : []));

  const money = table((h) => h[0] === "Period Ended");
  const line = (name: string) => money?.find((r) => r[0] === name);
  const financials = (money?.[0] ?? []).slice(1).map((period, i) => ({
    period, incomePaise: paise(line("Total Income")?.[i + 1], CRORE), patPaise: paise(line("Profit After Tax")?.[i + 1], CRORE),
  }));

  // Periods are not always in order, so pick the latest column by date.
  const kpi = table((h) => h[0] === "KPI");
  const dates = (kpi?.[0] ?? []).slice(1).map((d) => Date.parse(d) || 0);
  const col = dates.length ? dates.indexOf(Math.max(...dates)) + 1 : 0;
  const kpis = col ? kpi!.slice(1).flatMap((r) => (r[0] && r[col] ? [{ label: r[0], value: r[col]! }] : [])) : [];
  if (kpis.length) kpis.unshift({ label: "As of", value: kpi![0]![col]! });

  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]*>/g, "|").replace(/(\|\s*)+/g, "|");
  const managers = text.match(/\|(?:IPO\|)?\s*Lead Manager\(s\)\|(.{0,1500}?)\|\s*Lead Manager Reports/)?.[1];
  const link = (label: string, key: string) => {
    const value = String(objectWith(data, key)?.[key] ?? "");
    return /^https:\/\//.test(value) ? [{ label, url: value }] : [];
  };
  const [before, after] = [clean(issue.promoter_shareholding_pre_issue), clean(issue.promoter_shareholding_post_issue)];
  const reservation = RESERVED.flatMap(([category, key]) => {
    const shares = positive(issue[key]);
    return shares ? [{ category, shares }] : [];
  });

  return {
    source: { name: DETAILS_NAME, url, fetchedAt },
    registrar: clean(issue.registrar_name),
    faceValuePaise: paise(issue.face_value) || null,
    priceLowPaise: paise(issue.issue_price_lower) || null,
    freshIssuePaise: paise(issue.issue_size_fresh_in_amt),
    ofsPaise: paise(issue.issue_size_ofs_in_amt),
    promoterHolding: before && after ? { before, after } : null,
    leadManagers: managers?.split("|").flatMap((m) => clean(m) ?? []) ?? [],
    documents: [...link("RHP", "prospectus_rhp"), ...link("DRHP", "prospectus_drhp")],
    sellers, reservation, financials, kpis,
    bids: parseBids(objectWith(data, "no_of_application") ?? objectWith(data, "rii_shares_bid_for")),
  };
}

export async function fetchDetails(url: string, now: Date, fetcher: typeof fetch = fetch): Promise<IpoDetails> {
  return parseDetails(await fetchText(url, fetcher), url, now);
}
