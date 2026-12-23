import Link from "next/link";
import { Freshness, GmpNotice, Hero, Tags, gainColor } from "@/components/ui";
import { RULES, chanceText, chances, isTrust } from "@/lib/allotment";
import { day, istNow, percent, rupees, times } from "@/lib/format";
import { filterSchema, gainPercent, loadIpos, selectIpos, type Filters } from "@/lib/ipos";
import type { Ipo } from "@/lib/types";
import { freshSource } from "@/lib/view";

export const dynamic = "force-dynamic";

const TABS = [["open", "Open"], ["upcoming", "Upcoming"], ["closed", "Closed"], ["listed", "Listed"]] as const;
const TYPES = [["all", "All"], ["mainboard", "Mainboard"], ["sme", "SME"]] as const;
const SORTS = [["date", "Closing date"], ["gmp", "GMP %"], ["subscription", "Subscription"]] as const;

function Options<K extends "type" | "sort">({ label, name, options, filters }: { label: string; name: K; options: readonly (readonly [Filters[K], string])[]; filters: Filters }) {
  return (
    <div className="flex flex-wrap items-center gap-x-1" role="group" aria-label={label}>
      <span className="mr-1 text-sm text-muted">{label}</span>
      {options.map(([value, text]) => (
        <Link key={value} href={{ query: { ...filters, [name]: value } }} aria-current={filters[name] === value ? "true" : undefined}
          className="flex min-h-11 items-center rounded-lg px-2.5 text-sm aria-[current]:bg-brand-soft aria-[current]:font-semibold aria-[current]:text-brand">{text}</Link>
      ))}
    </div>
  );
}

const daysLeft = (close: string, today: string) => Math.round((Date.parse(close) - Date.parse(today)) / 86_400_000);

/** The one date that matters now. `hot` marks a last chance to act. */
function moment(ipo: Ipo, today: string): { text: string; hot: boolean } {
  if (ipo.status === "open" && ipo.close) {
    const left = daysLeft(ipo.close, today);
    return left <= 0 ? { text: "Closes today", hot: true } : { text: left === 1 ? "Closes tomorrow" : `${left} days left`, hot: false };
  }
  if (ipo.status === "upcoming") return { text: ipo.open ? `Opens ${day(ipo.open)}` : "Dates not set", hot: false };
  if (ipo.status === "listed") return { text: ipo.listing ? `Listed ${day(ipo.listing)}` : "Listed", hot: false };
  return ipo.allotmentOut ? { text: `Lists ${day(ipo.listing)}`, hot: false } : { text: `Allotment ${day(ipo.allotment)}`, hot: false };
}

function Card({ ipo, today }: { ipo: Ipo; today: string }) {
  const gain = gainPercent(ipo);
  const minimum = ipo.pricePaise && ipo.lotSize ? ipo.pricePaise * ipo.lotSize * (ipo.type === "SME" ? RULES.smeIndividualLots : 1) : null;
  const small = chances(ipo).find((c) => c.category === "Retail" || c.category === "Individual");
  const listedGain = ipo.listedPricePaise && ipo.pricePaise ? (ipo.listedPricePaise / ipo.pricePaise - 1) * 100 : null;
  const when = moment(ipo, today);
  const facts: [string, string][] = [
    ["Price", rupees(ipo.pricePaise)],
    ["Subscribed", times(ipo.subscriptionTimes)],
    ["Minimum", isTrust(ipo.name) ? "–" : rupees(minimum)],
  ];
  return (
    <li>
      <Link href={`/ipo/${ipo._id}`} className="flex h-full flex-col rounded-2xl bg-card p-4 transition-shadow hover:shadow-[0_0_0_2px_var(--brand)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="mb-2 text-lg font-bold leading-snug tracking-tight break-words">{ipo.name}</h2>
            <Tags {...ipo} />
          </div>
          <div className="shrink-0 text-right">
            <div className="text-sm text-muted">GMP</div>
            {ipo.gmpPaise === null ? <div className="text-muted">Not quoted</div> : (
              <div className={gainColor(gain)}><div className="text-2xl font-bold leading-tight">{rupees(ipo.gmpPaise)}</div><div className="font-medium">{percent(gain, true)}</div></div>
            )}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
        </dl>
        {small && ipo.status !== "listed" && (
          <div className="mt-4">
            <div className="flex justify-between text-sm"><span className="text-muted">{small.category} allotment chance</span><b>{chanceText(small)}</b></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, small.low * 100)}%` }} /></div>
          </div>
        )}
        {ipo.status === "listed" && <p className="mt-4 flex justify-between text-sm"><span className="text-muted">Listed at {rupees(ipo.listedPricePaise)}</span><b className={gainColor(listedGain)}>{percent(listedGain, true)}</b></p>}
        <p className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-sm text-muted">
          <span className={when.hot ? "rounded-full bg-hot px-2.5 py-0.5 font-semibold text-hot-ink" : "font-medium text-ink"}>{when.text}</span>
          <span>{day(ipo.open)} to {day(ipo.close)}</span>
        </p>
      </Link>
    </li>
  );
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const filters = filterSchema.parse(await searchParams);
  const { source, now } = await freshSource();
  const all = await loadIpos();
  const ipos = selectIpos(all, filters);
  const today = istNow(new Date(now)).date;
  const real = all.filter((i) => !i.isDemo);
  const open = real.filter((i) => i.status === "open");
  const closing = open.filter((i) => i.close === today).length;
  const top = real.filter((i) => i.status !== "listed" && i.gmpPaise !== null).sort((a, b) => gainPercent(b)! - gainPercent(a)!)[0];
  const allotted = real.filter((i) => i.status === "closed" && i.allotmentOut).length;
  return (
    <>
      <Hero title={open.length ? `${open.length} IPO${open.length === 1 ? "" : "s"} open now` : "No IPOs open now"}>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-field-line pt-4 sm:max-w-2xl">
          <div><dt className="text-sm text-field-muted">Closing today</dt><dd className={`text-2xl font-bold ${closing ? "text-hot" : ""}`}>{closing}</dd></div>
          <div><dt className="text-sm text-field-muted">Allotment out</dt><dd className="text-2xl font-bold">{allotted}</dd></div>
          <div className="min-w-0"><dt className="text-sm text-field-muted">Highest GMP</dt><dd>{top ? <><span className="text-2xl font-bold">{Math.round(gainPercent(top)!)}%</span> <span className="block truncate text-sm">{top.name}</span></> : <span className="text-2xl font-bold">–</span>}</dd></div>
        </dl>
        <form action="/" role="search" className="mt-5 flex gap-2 sm:max-w-2xl">
          <input type="hidden" name="tab" value={filters.tab} />
          <input type="hidden" name="type" value={filters.type} />
          <input type="hidden" name="sort" value={filters.sort} />
          <label htmlFor="q" className="sr-only">Search IPOs by name</label>
          <input id="q" key={filters.q} name="q" type="search" defaultValue={filters.q} maxLength={60} placeholder="Search all IPOs" className="min-h-12 min-w-0 flex-1 rounded-2xl bg-card px-4 text-base text-ink placeholder:text-muted" />
          <button className="min-h-12 rounded-xl bg-hot px-5 font-semibold text-hot-ink">Search</button>
        </form>
      </Hero>
      <div className="space-y-4">
        {filters.q ? (
          <p>Results for “{filters.q}”. <Link className="text-brand underline" href={{ query: { ...filters, q: "" } }}>Clear search</Link></p>
        ) : (
          <nav aria-label="IPO status" className="grid grid-cols-4 gap-1 rounded-xl bg-card p-1 sm:max-w-2xl">
            {TABS.map(([value, text]) => (
              <Link key={value} href={{ query: { ...filters, tab: value } }} aria-current={filters.tab === value ? "page" : undefined}
                className="flex min-h-11 items-center justify-center rounded-lg text-sm text-muted aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-on-brand sm:text-base">
                {text}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap gap-x-6">
          <Options label="Type" name="type" options={TYPES} filters={filters} />
          <Options label="Sort" name="sort" options={SORTS} filters={filters} />
        </div>
        {ipos.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ipos.map((i) => <Card key={i._id} ipo={i} today={today} />)}</ul>
        ) : (
          <p className="rounded-2xl bg-card p-6 text-center text-muted">{all.length ? "No IPOs match. Try another tab or filter." : "No IPO data has been saved yet."}</p>
        )}
        <Freshness source={source} now={now} />
        <GmpNotice />
      </div>
    </>
  );
}
