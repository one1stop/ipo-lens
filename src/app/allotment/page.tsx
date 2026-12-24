import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResultForm, type Choice } from "@/components/accounts";
import { Hero } from "@/components/ui";
import { IpoPicker } from "@/components/ipo-picker";
import { listApplications, listPans } from "@/lib/accounts";
import { isTrust, sizes } from "@/lib/allotment";
import { authEnabled, getUser } from "@/lib/auth";
import { day } from "@/lib/format";
import { loadIpos } from "@/lib/ipos";
import { BSE, statusPage } from "@/lib/registrars";
import { freshSource } from "@/lib/view";

export const metadata: Metadata = { title: "Allotment" };
export const dynamic = "force-dynamic";

const ORDER = { closed: 0, open: 1, listed: 2, upcoming: 3 };
const button = "flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 font-semibold text-on-brand";

export default async function AllotmentPage({ searchParams }: PageProps<"/allotment">) {
  if (!authEnabled()) notFound();
  const user = await getUser();
  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Hero title="Allotment" />
        <div className="space-y-4 rounded-2xl bg-card p-4"><p>Sign in to save PANs and track allotment for your family.</p><Link href="/account" className={button}>Sign in</Link></div>
      </div>
    );
  }
  await freshSource();
  const ipos = (await loadIpos()).filter((i) => !i.isDemo && i.status !== "upcoming")
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || Number(b.allotmentOut) - Number(a.allotmentOut) || (b.close ?? "").localeCompare(a.close ?? ""));
  const { ipo: wanted } = await searchParams;
  const ipo = ipos.find((i) => i._id === wanted) ?? ipos[0];
  if (!ipo) return <><Hero title="Allotment" /><p className="mt-4 rounded-2xl bg-card p-6 text-center text-muted">There are no IPOs to check yet.</p></>;

  const [pans, applications] = await Promise.all([listPans(user.id), listApplications(user.id, ipo._id)]);
  const registrar = ipo.details?.registrar;
  const page = statusPage(registrar);
  const known = isTrust(ipo.name) ? [] : sizes(ipo);
  const choices: Choice[] = known.map((s) => ({ ...s, label: s.category }));
  const lot = ipo.lotSize ?? 0;
  if (ipo.type === "SME") for (const c of ["sNII", "bNII"] as const) if (!known.length) choices.push({ category: c, label: c, applyShares: 0, winShares: 0 });
  if (!choices.length) choices.push({ category: "Retail", label: "Retail", applyShares: lot, winShares: lot });
  for (const c of ["Employee", "Shareholder"] as const) choices.push({ category: c, label: c, applyShares: lot, winShares: lot });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Hero title="Allotment" lead="Check each family PAN and keep the results together." />
      <IpoPicker slug={ipo._id} ipos={ipos.map((i) => ({ slug: i._id, label: `${i.name} (${i.allotmentOut && i.status === "closed" ? "allotment out" : i.status})` }))} />
      <section className="space-y-3 rounded-2xl bg-card p-4">
        <p>{ipo.allotmentOut || ipo.status === "listed" ? "Allotment is out." : `Allotment is expected on ${day(ipo.allotment)}.`} Registrar: {registrar ?? "not known yet"}.</p>
        <p className="text-muted">Registrars don&apos;t offer an automatic check. Copy a PAN below, check it on the official page, then save the result here.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {page && <a className={button} href={page.url} target="_blank" rel="noopener noreferrer">Open {page.name}</a>}
          <a className={page ? "flex min-h-11 items-center justify-center rounded-lg border border-line px-4 text-brand" : button} href={BSE.url} target="_blank" rel="noopener noreferrer">Open BSE</a>
        </div>
        {!page && registrar && <p className="text-sm text-muted">We don&apos;t have a confirmed link for this registrar. BSE covers most IPOs, but not those listed only on NSE.</p>}
        <p className="text-sm text-muted">If a page won&apos;t open, try mobile data. Some internet providers block these sites.</p>
      </section>
      {pans.length ? (
        <ul aria-label="Accounts" className="space-y-4">
          {pans.map((pan) => {
            const a = applications.find((x) => x.panId === pan.id);
            return <ResultForm key={`${ipo._id}-${pan.id}-${a ? "saved" : "new"}`} pan={pan} ipoId={ipo._id} choices={choices}
              saved={a ? { category: a.category, shares: a.shares, status: a.status, sharesAllotted: a.sharesAllotted } : null} />;
          })}
        </ul>
      ) : <div className="space-y-3 rounded-2xl bg-card p-4"><p>Save a PAN first.</p><Link href="/account" className={button}>Add a PAN</Link></div>}
    </div>
  );
}
