import Link from "next/link";
import { IpoCard } from "@/components/ipo-card";
import { Freshness, GmpNotice, Hero } from "@/components/ui";
import { authEnabled } from "@/lib/auth";
import { istNow } from "@/lib/format";
import { filterSchema, gainPercent, loadIpos, selectIpos, type Filters } from "@/lib/ipos";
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

export default async function Home({ searchParams }: PageProps<"/">) {
  const filters = filterSchema.parse(await searchParams);
  const { source, now } = await freshSource();
  const all = await loadIpos();
  const ipos = selectIpos(all, filters);
  const today = istNow(new Date(now)).date;
  const canCheck = authEnabled();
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
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ipos.map((i) => <IpoCard key={i._id} ipo={i} now={now} canCheck={canCheck} />)}</ul>
        ) : (
          <p className="rounded-2xl bg-card p-6 text-center text-muted">{all.length ? "No IPOs match. Try another tab or filter." : "No IPO data has been saved yet."}</p>
        )}
        <Freshness source={source} now={now} />
        <GmpNotice />
      </div>
    </>
  );
}
