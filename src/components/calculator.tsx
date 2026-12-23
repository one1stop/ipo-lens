"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { chanceText, type Size } from "@/lib/allotment";
import { plan, type Range } from "@/lib/calculator";
import { rupeeRange, rupees } from "@/lib/format";
import type { IpoStatus } from "@/lib/types";

export interface Option extends Size {
  scenarios: ({ factor: number } & Range)[];
}
const NAMES = { Retail: "Retail (up to ₹2 lakh)", Individual: "Individual investor", sNII: "sNII (₹2 to 10 lakh)", bNII: "bNII (above ₹10 lakh)" };
const field = "mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base";
const MAX = 20;

const money = (r: Range | null) => (!r ? "Not known yet" : r.high === null ? `${rupees(Math.round(r.low / 100) * 100)} or more` : rupeeRange(r.low, r.high));
const chance = (r: Range | null) => (r ? chanceText(r) : "Not known yet");

export function Calculator({ slug, status, pricePaise, gmpPaise, options, ipos }: {
  slug: string; status: IpoStatus; pricePaise: number; gmpPaise: number | null; options: Option[]; ipos: { slug: string; label: string }[];
}) {
  const router = useRouter();
  const [category, setCategory] = useState(options[0]!.category);
  const [accountsText, setAccounts] = useState("1");
  const [gmpText, setGmp] = useState(gmpPaise === null ? "" : String(gmpPaise / 100));

  const option = options.find((o) => o.category === category) ?? options[0]!;
  const n = Number(accountsText);
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX;
  const accounts = valid ? n : 1;
  const gmp = gmpText.trim() === "" || !Number.isFinite(Number(gmpText)) ? null : Math.round(Number(gmpText) * 100);
  const run = (s?: Range) => plan({ ...option, accounts, pricePaise, gmpPaise: gmp, low: s?.low ?? null, high: s?.high ?? null });
  const now = run(option.scenarios[0]);

  const results: [string, string, string][] = [
    ["blocked", "Money blocked", rupees(now.blockedPaise)],
    ["any", accounts === 1 ? "Chance of allotment" : "Chance of at least one allotment", chance(now.any)],
    ["win-profit", "Profit per allotment", now.winProfitPaise === null ? "No GMP" : rupees(now.winProfitPaise)],
    ["profit", "Average profit overall", gmp === null ? "No GMP" : money(now.profitPaise)],
  ];
  return (
    <>
      <div className="grid gap-4 rounded-2xl bg-card p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ipo">IPO</label>
          <select id="ipo" className={field} value={slug} onChange={(e) => router.push(`/calculator?ipo=${e.target.value}`)}>{ipos.map((i) => <option key={i.slug} value={i.slug}>{i.label}</option>)}</select>
        </div>
        <div>
          <label htmlFor="category">Category</label>
          <select id="category" className={field} value={option.category} onChange={(e) => setCategory(e.target.value as Option["category"])}>{options.map((o) => <option key={o.category} value={o.category}>{NAMES[o.category]}</option>)}</select>
        </div>
        <div>
          <label htmlFor="accounts">Accounts</label>
          <input id="accounts" className={field} type="number" inputMode="numeric" min={1} max={MAX} step={1} value={accountsText} onChange={(e) => setAccounts(e.target.value)} aria-invalid={!valid} aria-describedby="accounts-help" />
          <p id="accounts-help" className={`mt-1 text-sm ${valid ? "text-muted" : "text-loss"}`}>{valid ? "One application per PAN" : `Enter a whole number from 1 to ${MAX}. Showing 1 account.`}</p>
        </div>
        <div>
          <label htmlFor="gmp">GMP per share (₹)</label>
          <input id="gmp" className={field} type="number" inputMode="text" step="any" value={gmpText} onChange={(e) => setGmp(e.target.value)} aria-describedby="gmp-help" />
          <p id="gmp-help" className="mt-1 text-sm text-muted">{gmpPaise === null ? "Not quoted now. You can enter your own." : `Now ${rupees(gmpPaise)}. Change it to test other prices.`}</p>
        </div>
      </div>

      <section className="rounded-2xl bg-card p-4" aria-live="polite">
        <h2 className="mb-3 text-lg font-semibold">{status === "open" ? "If bidding closed now" : "Result"}</h2>
        <dl className="grid grid-cols-2 gap-4">
          {results.map(([id, label, value]) => <div key={id}><dt className="text-sm text-muted">{label}</dt><dd data-testid={id} className="text-xl font-bold break-words">{value}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm text-muted">
          Each account applies for {option.applyShares.toLocaleString("en-IN")} shares, the minimum, at {rupees(pricePaise)}. {option.applyShares !== option.winShares && `A winner gets only ${option.winShares.toLocaleString("en-IN")} shares. `}
          Average profit is what you might make per IPO over many similar ones, not a forecast for this one.
        </p>
      </section>

      {option.scenarios.length > 1 && (
        <section className="rounded-2xl bg-card p-4">
          <h2 className="mb-3 text-lg font-semibold">If more people apply before it closes</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-muted"><th scope="col" className="pb-2 text-left font-medium">Bids at close</th><th scope="col" className="pb-2 text-right font-medium">{accounts === 1 ? "Chance" : "At least one"}</th><th scope="col" className="pb-2 pl-3 text-right font-medium">Average profit</th></tr></thead>
            <tbody>
              {option.scenarios.map((s) => {
                const r = run(s);
                return <tr key={s.factor} className="border-t border-line"><th scope="row" className="py-2 text-left font-medium">{s.factor === 1 ? "Same as now" : `${s.factor} times as many`}</th><td className="py-2 text-right">{chance(r.any)}</td><td className="py-2 pl-3 text-right">{gmp === null ? "No GMP" : money(r.profitPaise)}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-muted">These are examples, not predictions. Bidding often jumps on the last day.</p>
        </section>
      )}
      <p className="text-sm text-muted">GMP is unofficial, unverified and unregulated. Profit is before tax and charges. Not investment advice.</p>
    </>
  );
}
