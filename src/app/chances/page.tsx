import type { Metadata } from "next";
import Link from "next/link";
import { Honeycomb, HoneycombShape } from "@/components/honeycomb";
import { Freshness, Hero } from "@/components/ui";
import { chanceText, chances, isTrust, oddsText, sizes, typical, type Chance } from "@/lib/allotment";
import { day, istNow, rupees, times } from "@/lib/format";
import { filterSchema, loadIpos } from "@/lib/ipos";
import type { Ipo } from "@/lib/types";
import { freshSource } from "@/lib/view";

export const metadata: Metadata = { title: "Chances" };
export const dynamic = "force-dynamic";

const TYPES = [["all", "All"], ["mainboard", "Mainboard"], ["sme", "SME"]] as const;
type Entry = { ipo: Ipo; odds: Chance[] };
const first = (e: Entry) => e.odds[0]?.low ?? 0;

function stage(ipo: Ipo, today: string): string {
  if (ipo.status === "open") return ipo.close === today ? "Closes today" : `Closes ${day(ipo.close)}`;
  return ipo.allotmentOut ? "Allotment out" : `Allotment ${day(ipo.allotment)}`;
}

/** Green from 25%, amber from 7%, red below. */
const tone = (percent: number) => (percent >= 25 ? "text-gain" : percent >= 7 ? "text-fair" : "text-loss");

function OddsCard({ ipo, odds, today }: Entry & { today: string }) {
  return (
    <li>
      <Link href={`/ipo/${ipo._id}`} className="block h-full rounded-2xl bg-card p-4 transition-shadow hover:shadow-[0_0_0_2px_var(--brand)]">
        <h3 className="text-lg font-bold leading-snug tracking-tight break-words">{ipo.name} {ipo.isDemo && <span className="rounded bg-warn px-1.5 align-middle text-sm text-warn-ink">DEMO</span>}</h3>
        <p className="text-sm text-muted">{ipo.type}, {times(ipo.subscriptionTimes)} subscribed. <span className="whitespace-nowrap font-medium text-ink">{stage(ipo, today)}</span></p>
        <dl className="mt-3">
          {sizes(ipo).map(({ category, applyShares }) => {
            const c = odds.find((o) => o.category === category);
            const percent = c ? typical(c) * 100 : null;
            return (
              <div key={category} className={`grid grid-cols-[7rem_minmax(0,1fr)] grid-rows-[1fr_auto_auto_1fr] gap-x-5 border-t border-line py-3 last:pb-0 ${percent === null ? "" : tone(percent)}`}>
                <dd className="row-span-4"><Honeycomb percent={percent} className="w-full" /></dd>
                <dt className="self-end text-sm text-muted">{category}</dt>
                {c ? (
                  <>
                    <dd className="text-2xl font-bold leading-tight tracking-tight text-ink">{oddsText(c)}</dd>
                    <dd className="font-bold">{chanceText(c, "+")}</dd>
                  </>
                ) : <dd className="row-span-2 self-start text-lg font-semibold text-muted">Not known</dd>}
                <dd className="text-sm text-muted">{rupees(Math.round((applyShares * ipo.pricePaise!) / 100) * 100)} needed</dd>
              </div>
            );
          })}
        </dl>
      </Link>
    </li>
  );
}

export default async function ChancesPage({ searchParams }: PageProps<"/chances">) {
  const { source, now } = await freshSource();
  const { type } = filterSchema.parse(await searchParams);
  const today = istNow(new Date(now)).date;
  const all: Entry[] = (await loadIpos())
    .filter((i) => (i.status === "open" || i.status === "closed") && (type === "all" || i.type.toLowerCase() === type))
    .map((ipo) => ({ ipo, odds: isTrust(ipo.name) ? [] : chances(ipo) }));
  // Best chance for the smallest applicant first, with the demo last.
  const known = all.filter((e) => e.odds.length).sort((a, b) => Number(a.ipo.isDemo) - Number(b.ipo.isDemo) || first(b) - first(a));
  const unknown = all.filter((e) => !e.odds.length);
  const groups = [["Open now", "open"], ["Closed, not listed yet", "closed"]] as const;
  return (
    <div className="space-y-5">
      <HoneycombShape />
      <Hero title="Allotment chances" lead="Your odds of getting shares with one application, in every category." />
      <nav aria-label="Type" className="grid grid-cols-3 gap-1 rounded-xl bg-card p-1 sm:max-w-md">
        {TYPES.map(([value, text]) => (
          <Link key={value} href={{ query: { type: value } }} aria-current={type === value ? "page" : undefined}
            className="flex min-h-11 items-center justify-center rounded-lg text-muted aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-on-brand">{text}</Link>
        ))}
      </nav>
      {groups.map(([title, status]) => {
        const list = known.filter((e) => e.ipo.status === status);
        return (
          <section key={status} aria-label={title}>
            <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
            {list.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((e) => <OddsCard key={e.ipo._id} {...e} today={today} />)}</ul>
              : <p className="rounded-2xl bg-card p-6 text-center text-muted">{status === "open" ? "No open IPO has enough bids to work out a chance yet." : "Nothing is waiting to list right now."}</p>}
          </section>
        );
      })}
      {unknown.length > 0 && (
        <p className="text-sm text-muted">No chance worked out yet: {unknown.map(({ ipo }, n) => <span key={ipo._id}>{n > 0 && ", "}<Link className="text-brand underline" href={`/ipo/${ipo._id}`}>{ipo.name}</Link></span>)}.</p>
      )}
      <div className="max-w-3xl space-y-2 text-sm text-muted">
        <p>Each honeycomb has 100 cells, and the filled ones are your chance out of 100. Green is 25% or better, amber is 7 to 25%, and red is below 7%.</p>
        <p>These are estimates for one valid application of the smallest size, which costs the amount shown. A + means that chance or better. For open IPOs, it is the chance if bidding closed now, and it usually falls as more people apply.</p>
        <p>sNII is for ₹2 to 10 lakh (from three lots in SME IPOs) and bNII is for more than ₹10 lakh. &ldquo;Not known&rdquo; means the shares for that category aren&apos;t published. QIB is for institutions, which get shares in proportion to their bids, so there is no lottery chance to show.</p>
      </div>
      <Freshness source={source} now={now} />
    </div>
  );
}
