import type { ReactNode } from "react";
import { istDateTime } from "@/lib/format";
import type { DataSource, IpoStatus } from "@/lib/types";

/** Blue area at the top of every page. */
export function Hero({ title, tags, lead, children }: { title: string; tags?: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="bleed mb-5 pb-6 pt-4 text-field-ink">
      <h1 className="text-3xl font-bold leading-tight tracking-tight break-words sm:text-4xl">{title}</h1>
      {tags && <div className="mt-3">{tags}</div>}
      {lead && <p className="mt-2 max-w-2xl text-field-muted">{lead}</p>}
      {children}
    </div>
  );
}

/** A bar for each value, scaled to the largest. */
export function Bars({ items, label }: { label: string; items: { name: string; value: number | null; text: string; note?: string }[] }) {
  const max = Math.max(...items.map((i) => i.value ?? 0), 0) || 1;
  return (
    <ul aria-label={label} className="space-y-3">
      {items.map((i) => (
        <li key={i.name}>
          <div className="flex items-baseline justify-between gap-3"><span>{i.name}{i.note && <span className="ml-2 text-sm text-muted">{i.note}</span>}</span><b>{i.text}</b></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${i.value ? Math.max(1.5, (i.value / max) * 100) : 0}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl bg-card p-4 sm:p-5">
      <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-medium break-words">{value}</dd></div>
      ))}
    </dl>
  );
}

/** First column is a label; the rest are right-aligned numbers. */
export function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={`pb-2 font-medium text-muted ${i ? "pl-3 text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-line">
              {r.map((v, i) => i ? <td key={i} className="py-2 pl-3 text-right">{v}</td> : <th key={i} scope="row" className="py-2 text-left font-medium">{v}</th>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Missing = ({ children }: { children: ReactNode }) => <p className="text-muted">{children}</p>;

const STATUS: Record<IpoStatus, string> = { open: "Open", upcoming: "Upcoming", closed: "Closed", listed: "Listed" };
export function Tags({ type, status, allotmentOut, isDemo }: { type: string; status: IpoStatus; allotmentOut: boolean; isDemo: boolean }) {
  return (
    <span className="flex flex-wrap gap-1.5 text-sm">
      {isDemo && <b className="rounded bg-warn px-1.5 text-warn-ink">DEMO</b>}
      <span className="rounded bg-brand-soft px-1.5 text-brand">{STATUS[status]}</span>
      {allotmentOut && status === "closed" && <span className="rounded bg-brand-soft px-1.5 text-brand">Allotment out</span>}
      <span className="rounded bg-bg px-1.5 text-ink">{type}</span>
    </span>
  );
}

export const gainColor = (v: number | null) => (!v ? "" : v > 0 ? "text-gain" : "text-loss");

export function GmpNotice() {
  return (
    <p className="text-sm text-muted">
      GMP is unofficial, unverified and unregulated. Not investment advice. The rupee value is worked out from the source&apos;s percentage.
    </p>
  );
}

const STALE_MS = 60 * 60_000;
export function Freshness({ source, now }: { source: DataSource; now: number }) {
  const { state, lastSuccessAt, lastError } = source;
  const stale = !lastSuccessAt || now - lastSuccessAt.getTime() > STALE_MS;
  const when = lastSuccessAt ? `Last updated ${istDateTime(lastSuccessAt)}.` : "No live data yet.";
  const problem = state === "blocked" ? "The data source is blocking us, so automatic updates have stopped."
    : state === "error" ? `The last update failed: ${lastError}.`
    : stale ? "These figures may be out of date. Reload in a moment for newer ones." : null;
  return problem
    ? <p role="status" className="rounded-lg bg-warn px-3 py-2 text-sm text-warn-ink">{problem} {when}</p>
    : <p className="text-sm text-muted">{when} Source: InvestorGain.</p>;
}
