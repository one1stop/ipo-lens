import type { FeedRow } from "@/lib/investorgain";
import { istNow } from "@/lib/format";

/** Made-up companies in the real feed's format, with dates relative to today. */
export function testRows(now: Date): FeedRow[] {
  const d = (n: number) => istNow(new Date(now.getTime() + n * 86_400_000)).date;
  const row = (id: number, name: string, status: string, sme: boolean, gmpPercent: string, price: string, sub: string, start: number, extra = ""): FeedRow => ({
    "~ipo_name": name, "~ipo_status1": status, "~ipo_category1": sme ? "SME" : "IPO", "~gmp_percent_calc": gmpPercent, "~max_gmp1": "120",
    "~urlrewrite_folder_name": `/gmp/${name.toLowerCase().replaceAll(" ", "-")}-ipo/${id}/`,
    Name: `<a href="/x">${name}</a> <span class="badge">${sme ? "NSE SME" : "IPO"}</span><span>${status}</span>${extra}`,
    "Price (₹)": price, Sub: sub, Lot: sme ? "1600" : "35", "IPO Size": "&#8377;429.07 Cr", "~P/E": "33.8", Anchor: "<span>✅</span>",
    "Updated-On": "<small><b>23-Dec 14:02</b></small>",
    "~Srt_Open": d(start), "~Srt_Close": d(start + 2), "~Srt_BoA_Dt": d(start + 3), "~Str_Listing": d(start + 6),
  });
  return [
    row(1, "Test Brewing", "O", false, "24.47", "425", "64.75x", -1),
    row(2, "Test Quiet", "O", true, "0.00", "72", "0.68x", -1),
    row(3, "Test Falling", "O", false, "-5.00", "100", "1.2x", -1),
    row(4, "Test Future", "U", true, "61.73", "81", "-", 5),
    row(5, "Test Finished", "C", false, "2.69", "819", "8.55x", -6, "<span>Allotted</span>"),
    row(6, "Test Listed", "LP", false, "38.98", "127", "132.64x", -12, "<span>L@166.00 (30.71%)</span>"),
  ];
}

export const categoryRows = [
  { "~id": "1", Name: "Test Brewing", Total: "64.75 <small>21st Dec 17:55</small>", QIB: "178", NII: "46.57", BHNI: "53.71", SHNI: "32.29", RII: "7.84" },
  { "~id": "2", Name: "Test Quiet", Total: "0.68", QIB: "0", NII: "-", BHNI: "-", SHNI: "-", RII: "0.68" },
];

/** A made-up page with the same structure as a Chittorgarh IPO page. */
export function detailsPage(): string {
  const issue = {
    note: 'quotes " and { braces }', nested: { a: 1 }, face_value: "1", issue_price_lower: 403, registrar_name: "Test Registrar", issue_size_fresh_in_amt: "0.00", issue_size_ofs_in_amt: "36728026975.00",
    shares_offered_anchor_investor: "25925665", shares_offered_qib_ex_anchor: "17283777", shares_offered_big_nii: "8641890", shares_offered_small_nii: "4320944",
    shares_offered_rii: "30246611", shares_offered_emp: null, shares_offered_market_maker: "", promoter_shareholding_pre_issue: "100%", promoter_shareholding_post_issue: "85.00%",
  };
  const bids = {
    bid_date: "Dec 21, 2026 17:54", qib_offered: 17283779, nii_offered: 12962833, nii_offered_big: 8641889, nii_offered_small: 4320944, rii_offered: 30246610, emp_offered: 0, other_offered: 0,
    qib_shares_bid_for: 3076511130, nii_shares_bid_for: 603689800, nii_shares_bid_for_big: 464171890, nii_shares_bid_for_small: 139517910, rii_shares_bid_for: 237037395,
    rii_by_application: "", total_application: 5898254, no_of_application: "5898254.00",
  };
  const data = JSON.stringify({ ipoData: [{ id: 3190, prospectus_rhp: "https://example.com/rhp.pdf", prospectus_drhp: "javascript:alert(1)" }], issue, ipoBiddingDetails: [bids] });
  const push = (s: string) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  const table = (rows: string[][]) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td class="x"><b>${c}</b></td>`).join("")}</tr>`).join("")}</table>`;
  return `<html><h2>IPO</h2><h3>Lead Manager(s)</h3><a>First Capital</a><a>Second &amp; Co</a><a>Lead Manager Reports</a>
    ${table([["Name", "Category", "No. of Shares Offered", "Amount (₹ cr.)"], ["Big Holder", "Promoter", "8,64,18,887", "3,672.80"], ["Total", "", "8,64,18,887", "3,672.80"]])}
    ${table([["Period Ended", "30 Sep 2026", "31 Mar 2026"], ["Total Income", "5,543.38", "8,814.96"], ["Profit After Tax", "306.39", "534.51"]])}
    ${table([["KPI", "Mar 31, 2026", "Sep 30, 2026"], ["ROE", "23.76%", "12.95%"]])}
    ${push(data.slice(0, 200))}${push(data.slice(200))}</html>`;
}
