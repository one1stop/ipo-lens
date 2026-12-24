import Link from "next/link";
import type { ReactNode } from "react";
import { Countdown, ShareButton } from "@/components/live";
import { gainColor } from "@/components/ui";
import { RULES, chanceText, chances, isTrust } from "@/lib/allotment";
import { count, crore, day, dayRange, percent, priceBand, rupees, times } from "@/lib/format";
import { gainPercent } from "@/lib/ipos";
import type { Ipo } from "@/lib/types";

const initials = (name: string) => name.split(/\s+/).filter((w) => /^[a-z0-9]/i.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const at = (date: string, time: string) => Date.parse(`${date}T${time}:00+05:30`);

/** Where the IPO is in its life: a countdown while a deadline is ahead, otherwise what happened last. */
function Stage({ ipo, now }: { ipo: Ipo; now: number }) {
  if (ipo.status === "open" && ipo.close) return <Countdown label="Closes in" done="Bidding closed" spoken={`Open. Closes ${day(ipo.close)}, 5 pm`} at={at(ipo.close, "17:00")} now={now} />;
  if (ipo.status === "upcoming") {
    return ipo.open ? <Countdown label="Opens in" done="Opens today" spoken={`Upcoming. Opens ${day(ipo.open)}, 10 am`} at={at(ipo.open, "10:00")} now={now} />
      : <p className="text-muted">Opening date not set</p>;
  }
  if (ipo.status === "listed") {
    const gain = ipo.listedPricePaise && ipo.pricePaise ? (ipo.listedPricePaise / ipo.pricePaise - 1) * 100 : null;
    return <p className="flex justify-between gap-3"><span>Listed{ipo.listedPricePaise ? ` at ${rupees(ipo.listedPricePaise)}` : ""}</span><b className={gainColor(gain)}>{percent(gain, true)}</b></p>;
  }
  if (ipo.status === "closed") return <p className="flex justify-between gap-3"><span>Bidding closed</span><b>{ipo.allotmentOut ? "Allotment out" : "Awaiting allotment"}</b></p>;
  return <p>Open now</p>;
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3"><dt className="text-muted">{label}</dt><dd className="text-right font-semibold">{children}</dd></div>
);
const block = "border-t border-line px-4 py-3";
const pill = "flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold";

export function IpoCard({ ipo, now, canCheck }: { ipo: Ipo; now: number; canCheck: boolean }) {
  const gain = gainPercent(ipo);
  const minimum = ipo.pricePaise && ipo.lotSize && !isTrust(ipo.name) ? ipo.pricePaise * ipo.lotSize * (ipo.type === "SME" ? RULES.smeIndividualLots : 1) : null;
  const small = chances(ipo).find((c) => c.category === "Retail" || c.category === "Individual");
  const path = `/ipo/${ipo._id}`;
  const action = ipo.status === "open" ? { href: `${path}#apply`, text: "How to apply" }
    : ipo.status === "closed" && ipo.allotmentOut && canCheck && !ipo.isDemo ? { href: `/allotment?ipo=${ipo._id}`, text: "Check allotment" } : null;
  return (
    // The View link covers the whole card; the other buttons sit above it.
    <li className="relative flex flex-col overflow-hidden rounded-2xl bg-card transition-shadow hover:shadow-[0_0_0_2px_var(--brand)]">
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
        <h2 className="min-w-0 text-lg font-bold leading-snug tracking-tight break-words">
          {ipo.name} {ipo.isDemo && <span className="rounded bg-warn px-1.5 align-middle text-sm text-warn-ink">DEMO</span>}
        </h2>
        <div className="shrink-0 text-right">
          <div><span className="text-sm text-muted">GMP</span> {ipo.gmpPaise !== null && <b className={`ml-1 text-xl leading-none ${gainColor(gain)}`}>{rupees(ipo.gmpPaise)}</b>}</div>
          <div className={`text-sm ${ipo.gmpPaise === null ? "text-muted" : `font-medium ${gainColor(gain)}`}`}>{ipo.gmpPaise === null ? "Not quoted" : percent(gain, true)}</div>
        </div>
      </div>
      <div className={block}><Stage ipo={ipo} now={now} /></div>
      <div className={`${block} flex items-center gap-4`}>
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-xl font-bold text-brand">{initials(ipo.name)}</span>
        <dl className="min-w-0 flex-1 space-y-0.5 text-sm">
          <Row label="Dates">{dayRange(ipo.open, ipo.close)}</Row>
          <Row label="Price">{priceBand(ipo.details?.priceLowPaise, ipo.pricePaise)}</Row>
          <Row label="Lot size">{ipo.lotSize ? `${count(ipo.lotSize)} shares` : "–"}</Row>
          <Row label="Issue size">{crore(ipo.issueSizePaise)}</Row>
        </dl>
      </div>
      <dl className={`${block} space-y-0.5 text-sm`}>
        <Row label="Allotment date">{day(ipo.allotment, true)}</Row>
        <Row label="Listing date">{day(ipo.listing, true)}</Row>
        <Row label="Minimum amount">{rupees(minimum)}</Row>
        {ipo.status !== "upcoming" && <Row label="Subscribed">{times(ipo.subscriptionTimes)}</Row>}
        {small && ipo.status !== "listed" && <Row label={`${small.category} allotment chance`}>{chanceText(small)}</Row>}
      </dl>
      <div className={`${block} mt-auto flex gap-2`}>
        <Link href={path} aria-label={`View ${ipo.name}`} className={`${pill} after:absolute after:inset-0 ${action ? "border border-line text-brand" : "flex-1 bg-brand text-on-brand"}`}>View</Link>
        <ShareButton name={ipo.name} path={path} className="relative z-10 flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-brand-soft px-3 text-brand" />
        {action && <Link href={action.href} aria-label={`${action.text}: ${ipo.name}`} className={`${pill} relative z-10 flex-1 bg-brand text-on-brand`}>{action.text}</Link>}
      </div>
      <p className={`px-4 py-1.5 text-center text-sm font-semibold ${ipo.type === "SME" ? "bg-line text-ink" : "bg-brand-soft text-brand"}`}>{ipo.type === "SME" ? ipo.exchange ?? "SME" : "Mainboard"}</p>
    </li>
  );
}
