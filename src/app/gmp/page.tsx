import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, Freshness, GmpNotice, Hero, Missing, Section, Tags, gainColor } from "@/components/ui";
import { percent, rupees } from "@/lib/format";
import { accuracy, gmpKpis, outcome } from "@/lib/gmp";
import { gainPercent, loadIpos, loadPreviousGmp } from "@/lib/ipos";
import { freshSource } from "@/lib/view";

export const metadata: Metadata = { title: "GMP" };
export const dynamic = "force-dynamic";

function change(now: number, before: number | null | undefined): string {
  if (before === undefined || before === null) return "No earlier value";
  if (now === before) return "No change today";
  return `${now > before ? "Up" : "Down"} ${rupees(Math.abs(now - before))} today`;
}

/** Colour shows the direction; screen readers hear it. */
function Gap({ miss }: { miss: number }) {
  const size = Math.abs(miss).toFixed(1);
  if (size === "0.0") return size;
  return <b className={miss > 0 ? "text-gain" : "text-loss"}>{size}<span className="sr-only">{miss > 0 ? " higher" : " lower"}</span></b>;
}

export default async function GmpPage() {
  const { source, now } = await freshSource();
  const all = await loadIpos();
  const active = all.filter((i) => i.status !== "listed");
  const quoted = active.filter((i) => i.gmpPaise !== null).sort((a, b) => gainPercent(b)! - gainPercent(a)!);
  const silent = active.filter((i) => i.gmpPaise === null);
  const before = await loadPreviousGmp(quoted.map((i) => i._id));
  const past = all.filter((i) => i.status === "listed" && !i.isDemo).flatMap((ipo) => {
    const result = outcome(ipo.gmpPaise, ipo.pricePaise, ipo.listedPricePaise);
    return result ? [{ ipo, ...result }] : [];
  });
  const record = accuracy(past);
  return (
    <div className="space-y-4">
      <Hero title="GMP" lead="What the unofficial market pays above the issue price, and how often it has been right." />
      <Freshness source={source} now={now} />
      {quoted.length ? (
        <ul aria-label="Current GMP" className="divide-y divide-line rounded-2xl bg-card">
          {quoted.map((ipo) => {
            const kpi = gmpKpis(ipo.gmpPaise, ipo.pricePaise, ipo.lotSize)!;
            return (
              <li key={ipo._id}>
                <Link href={`/ipo/${ipo._id}`} className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h2 className="mb-1.5 font-semibold leading-snug break-words">{ipo.name}</h2>
                    <Tags {...ipo} />
                    <p className="mt-1.5 text-sm text-muted">{rupees(ipo.pricePaise)}, may list near {rupees(kpi.listingPaise)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={gainColor(kpi.gainPercent)}><span className="text-xl font-bold">{rupees(ipo.gmpPaise)}</span><div>{percent(kpi.gainPercent, true)}</div></div>
                    <div className="mt-1 text-sm text-muted">{change(ipo.gmpPaise!, before.get(ipo._id))}</div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="rounded-2xl bg-card p-6 text-center text-muted">No current IPO has a GMP right now.</p>}
      {silent.length > 0 && (
        <p className="text-sm text-muted">Not quoted: {silent.map((i, n) => <span key={i._id}>{n > 0 && ", "}<Link className="text-brand underline" href={`/ipo/${i._id}`}>{i.name}</Link></span>)}.</p>
      )}
      <GmpNotice />

      <Section title="How close was GMP?">
        {record ? (
          <>
            <p className="mb-1"><b>Right direction for {record.right} of {record.count}</b> listed IPOs. On average, the listing gain was {record.averageMiss.toFixed(1)} percentage points away from what GMP suggested.</p>
            <p className="mb-4 text-sm text-muted">This compares the last GMP before listing with the listing price. An IPO that listed exactly at its issue price counts as wrong. IPOs without a GMP are left out{record.count < 30 ? ", and this is still a small sample" : ""}. A <b className="text-gain">green</b> gap means it listed higher than GMP suggested, and <b className="text-loss">red</b> means lower.</p>
            <DataTable head={["IPO", "GMP said", "Listed", "Gap"]} rows={past.map((p) => [p.ipo.name, percent(p.gmpPercent, true), percent(p.listedPercent, true), <Gap key="gap" miss={p.miss} />])} />
          </>
        ) : <Missing>This fills in once IPOs with a GMP have listed.</Missing>}
      </Section>
    </div>
  );
}
