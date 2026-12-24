import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DataTable, Facts, Freshness, GmpNotice, Hero, Missing, Section, Tags } from "@/components/ui";
import { HowToApply } from "@/components/how-to-apply";
import { Applications, SharesTable } from "@/components/subscription";
import { Trend } from "@/components/trend";
import { averageRetailLots, chanceText, chances, isTrust, oddsText, sizes } from "@/lib/allotment";
import { count, crore, day, istDateTime, istNow, percent, priceBand, rupeeRange, rupees, times } from "@/lib/format";
import { gmpKpis } from "@/lib/gmp";
import { loadIpo } from "@/lib/ipos";
import type { Categories } from "@/lib/types";
import { freshSource } from "@/lib/view";

export const dynamic = "force-dynamic";
const load = cache(loadIpo);

const NAMES = { Retail: "Retail", Individual: "Individual investor", sNII: "sNII (₹2 to 10 lakh)", bNII: "bNII (above ₹10 lakh)" };
const ROWS: [keyof Categories, string, string?][] = [["qib", "QIB"], ["nii", "NII"], ["bnii", "bNII"], ["snii", "sNII"], ["retail", "Retail", "Individual"]];

export async function generateMetadata({ params }: PageProps<"/ipo/[slug]">): Promise<Metadata> {
  return { title: (await load((await params).slug))?.ipo.name ?? "IPO not found" };
}

export default async function IpoPage({ params }: PageProps<"/ipo/[slug]">) {
  const { source, details, now } = await freshSource();
  const data = await load((await params).slug);
  if (!data) notFound();
  const { ipo, gmp, subscription } = data;
  const d = ipo.details;
  const today = istNow(new Date(now)).date;
  const odds = chances(ipo);
  const bids = d?.bids;
  const kpi = gmpKpis(ipo.gmpPaise, ipo.pricePaise, ipo.lotSize);
  const lots = averageRetailLots(ipo);
  const smallest = ipo.status === "open" && !isTrust(ipo.name) ? sizes(ipo)[0] : undefined;
  const small = odds.find((o) => o.category === "Retail");
  const perLot = kpi?.profitPerLotPaise ?? null;
  const expected = small && small.high !== null && perLot !== null ? rupeeRange(...([small.low * perLot, small.high * perLot].sort((a, b) => a - b) as [number, number])) : null;
  const missing = !ipo.detailsUrl && details.catalogueAt ? "We couldn't find this IPO at our details source."
    : details.state === "blocked" ? "Our details source is blocking us, so this can't load for now."
    : "Not loaded yet. Details arrive a few IPOs at a time, so check again later.";
  const listedGain = ipo.listedPricePaise && ipo.pricePaise ? (ipo.listedPricePaise / ipo.pricePaise - 1) * 100 : null;
  const share = (n: number, all: { shares: number }[]) => percent((n / all.reduce((s, r) => s + r.shares, 0)) * 100);
  return (
    <div className="space-y-4">
      <div>
        <Link href="/" className="bleed flex min-h-11 items-center text-field-muted">← All IPOs</Link>
        <Hero title={ipo.name} tags={<Tags {...ipo} />}>
          <div className="mt-5 grid gap-5 border-t border-field-line pt-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-12">
            <div>
              <p className="text-field-muted">Grey market premium</p>
              {kpi ? <p><span className="text-5xl font-bold tracking-tight">{rupees(ipo.gmpPaise)}</span> <span className="ml-1 text-xl font-semibold">{percent(kpi.gainPercent, true)}</span></p> : <p className="text-3xl font-bold">Not quoted</p>}
              {ipo.gmpByHand && <p className="text-sm text-field-muted">Entered by hand</p>}
            </div>
            {ipo.pricePaise !== null && (
              <div className="max-w-xl space-y-2 self-end">
                {([["Issue price", ipo.pricePaise, "bg-field-ink"], ...(ipo.listedPricePaise ? [["Listed at", ipo.listedPricePaise, "bg-hot"]] : kpi ? [["May list near", kpi.listingPaise, "bg-hot"]] : [])] as [string, number, string][]).map(([name, value, color]) => (
                  <div key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
                    <span className="text-sm text-field-muted">{name}</span>
                    <span aria-hidden className="h-3"><span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(1, (value / Math.max(ipo.pricePaise!, ipo.listedPricePaise ?? kpi?.listingPaise ?? 0)) * 100)}%` }} /></span>
                    <b className="text-right">{rupees(value)}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Hero>
      </div>
      {ipo.isDemo ? <p className="rounded-lg bg-warn px-3 py-2 text-sm text-warn-ink">Demo data. This company and every figure here are invented.</p> : <Freshness source={source} now={now} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-4">
        <Section title="Timeline">
          <ol className="grid grid-cols-4">
            {([["Opens", ipo.open], ["Closes", ipo.close], ["Allotment", ipo.allotment], ["Listing", ipo.listing]] as const).map(([name, date], i) => {
              const done = date !== null && date < today, isToday = date === today;
              return (
                <li key={name} className="relative">
                  {i > 0 && <span aria-hidden className={`absolute right-full top-[7px] h-0.5 w-[calc(100%-16px)] ${done || isToday ? "bg-brand" : "bg-line"}`} />}
                  <span aria-hidden className={`mb-2 block size-4 rounded-full border-2 ${isToday ? "border-hot bg-hot" : done ? "border-brand bg-brand" : "border-line bg-card"}`} />
                  <span className="block text-sm text-muted">{name}</span><span className="block font-semibold">{day(date)}</span>{isToday && <span className="text-sm">Today</span>}
                </li>
              );
            })}
          </ol>
        </Section>

        <Section title="Subscription">
          <p><span className="text-3xl font-bold">{times(ipo.subscriptionTimes)}</span> <span className="text-muted">overall</span></p>
          {ipo.categories && !bids && (
            <div className="mt-4"><DataTable head={["Category", "Times"]} rows={ROWS.map(([key, name, sme]) => [ipo.type === "SME" && sme ? sme : name, times(ipo.categories![key])])} /></div>
          )}
          <SharesTable ipo={ipo} />
          <div className="mt-5"><Trend readings={subscription} label="Subscription" format={times} /></div>
        </Section>

        <Applications ipo={ipo} />

        {smallest && ipo.pricePaise && ipo.lotSize && (
          <div id="apply" className="scroll-mt-4">
            <Section title="How to apply">
              <HowToApply lots={smallest.applyShares / ipo.lotSize} shares={count(smallest.applyShares)} price={rupees(ipo.pricePaise)} amount={rupees(smallest.applyShares * ipo.pricePaise)} closes={day(ipo.close)} mainboard={ipo.type === "Mainboard"} />
            </Section>
          </div>
        )}

        <Section title="Allotment chance">
          {odds.length ? (
            <>
              <DataTable head={["Category", "Odds", "Chance", "Winners"]} rows={odds.map((o) => [NAMES[o.category], <b key="odds" className="whitespace-nowrap">{oddsText(o)}</b>, <span key="chance" className="whitespace-nowrap">{chanceText(o, "+")}</span>, count(o.winners)])} />
              <p className="mt-3 text-sm text-muted">
                {ipo.status === "open" ? "This is the chance if bidding closed now. It usually falls as more people apply. " : ""}
                These are estimates for one valid application. A + means that chance or better. {bids?.totalApplications
                  ? `They use ${count(bids.totalApplications)} total applications, counted ${istDateTime(bids.at)}${ipo.categories && ipo.status === "open" ? " and adjusted for newer bids" : ""}. `
                  : ""}
                Applications in each category aren&apos;t published, so we work them out from the shares bid.
                {lots && ` The average retail application is for about ${((lots.low + lots.high) / 2).toFixed(1)} lots.`}
              </p>
              {ipo.status !== "listed" && <Link href="/chances" className="mt-2 inline-flex min-h-11 items-center text-brand underline">Compare with other IPOs</Link>}
            </>
          ) : <Missing>{ipo.status === "upcoming" && d ? "We'll work this out once bidding opens." : d ? "There isn't enough bidding data to work this out." : missing}</Missing>}
        </Section>

        <Section title="Grey market premium">
          <Facts items={[
            ["Profit per lot, before tax", rupees(kpi?.profitPerLotPaise ?? null)],
            ["Highest GMP", rupees(ipo.gmpHighPaise)],
            ...(expected && ipo.status !== "listed" ? [["Average profit per retail application", expected] as [string, string]] : []),
            ...(ipo.listedPricePaise ? [["Listed at", `${rupees(ipo.listedPricePaise)} (${percent(listedGain, true)})`] as [string, string]] : []),
          ]} />
          <div className="my-4"><Trend readings={gmp} label="GMP" format={(v) => rupees(v)} /></div>
          <GmpNotice />
        </Section>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4">
        <Section title="Overview">
          <Facts items={[
            ["Price", priceBand(d?.priceLowPaise, ipo.pricePaise)], ["Lot size", count(ipo.lotSize)], ["Issue size", crore(ipo.issueSizePaise)],
            ["P/E", ipo.peRatio?.toString() ?? "–"], ["Anchor investors", ipo.hasAnchor === null ? "–" : ipo.hasAnchor ? "Yes" : "No"], ["Exchange", ipo.exchange ?? "–"],
            ["Face value", rupees(d?.faceValuePaise ?? null)], ["Fresh issue", crore(d?.freshIssuePaise ?? null)], ["Offer for sale", crore(d?.ofsPaise ?? null)],
            ["Promoter holding", d?.promoterHolding ? `${d.promoterHolding.before} to ${d.promoterHolding.after}` : "–"],
            ["Registrar", d?.registrar ?? "–"], ["Lead managers", d?.leadManagers.join(", ") || "–"],
          ]} />
          {!!d?.documents.length && (
            <p className="mt-3 flex gap-4">{d.documents.map((x) => <a key={x.label} href={x.url} rel="noreferrer" className="inline-flex min-h-11 items-center text-brand underline">{x.label} document</a>)}</p>
          )}
        </Section>

        <Section title="Reservation">
          {d?.reservation.length ? <DataTable head={["Category", "Shares", "Share"]} rows={d.reservation.map((r) => [ipo.type === "SME" && r.category === "Retail" ? "Individual" : r.category, count(r.shares), share(r.shares, d.reservation)])} />
            : <Missing>{d ? "Not published yet." : missing}</Missing>}
        </Section>

        <Section title="Selling shareholders">
          {d?.sellers.length ? <DataTable head={["Seller", "Shares", "Value", "% of sale"]} rows={d.sellers.map((s) => [s.name, count(s.shares), crore(ipo.pricePaise && s.shares * ipo.pricePaise), share(s.shares, d.sellers)])} />
            : <Missing>{!d ? missing : d.ofsPaise === 0 ? "None. Every share in this IPO is newly issued by the company." : "Not published yet."}</Missing>}
        </Section>

        <Section title="Financials">
          {d?.financials.length ? <DataTable head={["Period to", "Income", "Profit after tax"]} rows={d.financials.map((f) => [f.period, crore(f.incomePaise), crore(f.patPaise)])} />
            : <Missing>{d ? "Not published yet." : missing}</Missing>}
          {!!d?.kpis.length && <div className="mt-4 border-t border-line pt-3"><Facts items={d.kpis.map((k) => [k.label, k.value])} /></div>}
        </Section>
        </div>
      </div>
    </div>
  );
}
