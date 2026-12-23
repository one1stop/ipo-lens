import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddPan, DeleteEverything, PanRow } from "@/components/accounts";
import { LoginForm, SignOut } from "@/components/login";
import { Hero, Missing, Section, gainColor } from "@/components/ui";
import { MAX_PANS, listApplications, listPans, successRate } from "@/lib/accounts";
import { isAdmin } from "@/lib/admin";
import { authEnabled, getUser } from "@/lib/auth";
import { count, rupees } from "@/lib/format";
import { loadIpos } from "@/lib/ipos";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

const STATUS = { waiting: "Waiting", allotted: "Allotted", not_allotted: "Not allotted" };

export default async function AccountPage() {
  if (!authEnabled()) notFound();
  const user = await getUser();
  if (!user) {
    return <div className="mx-auto max-w-md space-y-4"><Hero title="Sign in" lead="You sign in with a 6-digit code, so there is no password to remember." /><div className="rounded-2xl bg-card p-4"><LoginForm /></div></div>;
  }
  const [pans, applications, ipos] = await Promise.all([listPans(user.id), listApplications(user.id), loadIpos()]);
  const listed = new Map(ipos.map((i) => [i._id, i.listedPricePaise]));
  const rate = successRate(applications);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Hero title="Your account" lead={rate ? `${rate.won} of ${rate.decided} applications got an allotment (${Math.round((rate.won / rate.decided) * 100)}%).` : "Family PANs and their IPO history."} />
      <Section title="PANs">
        {pans.length ? <ul className="divide-y divide-line">{pans.map((p) => <PanRow key={p.id} pan={p} count={applications.filter((a) => a.panId === p.id).length} />)}</ul> : <Missing>No PANs saved yet.</Missing>}
        {pans.length < MAX_PANS && (
          <details className="mt-3 border-t border-line pt-1" open={!pans.length}>
            <summary className="flex min-h-11 cursor-pointer items-center text-brand">Add a PAN</summary>
            <div className="pt-2"><AddPan /></div>
          </details>
        )}
      </Section>
      <Section title="IPO history">
        {applications.length ? (
          <ul className="divide-y divide-line">
            {applications.map((a) => {
              const price = listed.get(a.ipoId);
              const gain = a.status === "allotted" && price && a.pricePaise ? (price - a.pricePaise) * a.sharesAllotted : null;
              return (
                <li key={a._id} className="flex justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link href={`/allotment?ipo=${a.ipoId}`} className="font-medium break-words text-brand">{a.ipoName}</Link>
                    <p className="text-sm text-muted">{pans.find((p) => p.id === a.panId)?.nickname}, {a.category}, {count(a.shares)} shares{a.pricePaise !== null && ` (${rupees(a.shares * a.pricePaise)})`}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-medium">{STATUS[a.status]}</div>
                    {a.status === "allotted" && <div className="text-sm text-muted">{count(a.sharesAllotted)} shares</div>}
                    {gain !== null && <div className={`text-sm ${gainColor(gain)}`}>{rupees(gain)} at listing</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <Missing>Nothing yet. Save results on the <Link className="text-brand underline" href="/allotment">Allotment page</Link> and they build up here.</Missing>}
      </Section>
      <Section title="Your data">
        <p>Signed in as <b className="break-all">{user.email}</b></p>
        <div className="my-3 flex flex-col items-start">
          {isAdmin(user.email) && <Link href="/admin" className="inline-flex min-h-11 items-center text-brand underline">Admin tools</Link>}
          <a href="/account/export" download className="inline-flex min-h-11 items-center text-brand underline">Download my data</a>
          <DeleteEverything />
        </div>
        <SignOut />
      </Section>
    </div>
  );
}
