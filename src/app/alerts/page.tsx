import type { Metadata } from "next";
import Link from "next/link";
import { AlertList } from "@/components/alert-list";
import { Freshness, Hero, Section } from "@/components/ui";
import { listApplications, listPans } from "@/lib/accounts";
import { BIG_MOVE_PERCENT, buildAlerts } from "@/lib/alerts";
import { authEnabled, getUser } from "@/lib/auth";
import { loadIpos, loadPreviousGmp } from "@/lib/ipos";
import { freshSource } from "@/lib/view";

export const metadata: Metadata = { title: "Alerts" };
export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const { source, now } = await freshSource();
  const ipos = await loadIpos();
  const alerts = buildAlerts(ipos, await loadPreviousGmp(ipos.map((i) => i._id)));
  const user = authEnabled() ? await getUser() : null;
  const ready = new Set(ipos.filter((i) => i.allotmentOut || i.status === "listed").map((i) => i._id));
  const waiting = user ? (await listApplications(user.id)).filter((a) => a.status === "waiting" && ready.has(a.ipoId)) : [];
  const names = new Map(user && waiting.length ? (await listPans(user.id)).map((p) => [p.id, p.nickname]) : []);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Hero title="Alerts" lead={alerts.length ? `${alerts.length} thing${alerts.length === 1 ? "" : "s"} to know today.` : "Nothing needs your attention today."} />
      {waiting.length > 0 && (
        <Section title="Your results to check">
          <ul className="divide-y divide-line">
            {waiting.map((a) => <li key={a._id}><Link href={`/allotment?ipo=${a.ipoId}`} className="flex min-h-12 items-center justify-between gap-3 py-2"><span className="min-w-0 font-medium break-words text-brand">{a.ipoName}</span><span className="shrink-0 text-muted">{names.get(a.panId)}</span></Link></li>)}
          </ul>
        </Section>
      )}
      {alerts.length > 0 && <AlertList alerts={alerts} />}
      <p className="text-sm text-muted">You&apos;ll see the last day to apply, allotments, listings, IPOs opening, and GMP moves of {BIG_MOVE_PERCENT}% or more of the issue price. Alerts show inside the app only.</p>
      <Freshness source={source} now={now} />
    </div>
  );
}
