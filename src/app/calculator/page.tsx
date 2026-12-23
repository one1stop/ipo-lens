import type { Metadata } from "next";
import { Calculator, type Option } from "@/components/calculator";
import { Freshness, Hero } from "@/components/ui";
import { chancesIfBidsGrow, isTrust, sizes } from "@/lib/allotment";
import { loadIpos } from "@/lib/ipos";
import { freshSource } from "@/lib/view";

export const metadata: Metadata = { title: "Calculator" };
export const dynamic = "force-dynamic";

const ORDER = { open: 0, upcoming: 1, closed: 2, listed: 3 };
const GROWTH = [1, 2, 4];

export default async function CalculatorPage({ searchParams }: PageProps<"/calculator">) {
  const { source, now } = await freshSource();
  const ipos = (await loadIpos()).filter((i) => i.status !== "listed" && !isTrust(i.name) && sizes(i).length)
    .sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name));
  const { ipo: wanted } = await searchParams;
  const ipo = ipos.find((i) => i._id === wanted) ?? ipos[0];
  if (!ipo) return <><Hero title="Calculator" /><p className="mt-4 rounded-2xl bg-card p-6 text-center text-muted">There are no current IPOs to work with.</p></>;

  // Bids can only grow while the IPO is open.
  const scenarios = (ipo.status === "open" ? GROWTH : [1]).map((factor) => ({ factor, chances: chancesIfBidsGrow(ipo, factor) }));
  const options: Option[] = sizes(ipo).map((size) => ({
    ...size,
    scenarios: scenarios.flatMap(({ factor, chances }) => {
      const c = chances.find((x) => x.category === size.category);
      return c ? [{ factor, low: c.low, high: c.high }] : [];
    }),
  }));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Hero title="Calculator" lead="See what you would block, your chance and your likely profit across family accounts." />
      {ipo.isDemo ? <p className="rounded-lg bg-warn px-3 py-2 text-sm text-warn-ink">Demo data. This company and its figures are invented.</p> : <Freshness source={source} now={now} />}
      <Calculator key={ipo._id} slug={ipo._id} status={ipo.status} pricePaise={ipo.pricePaise!} gmpPaise={ipo.gmpPaise} options={options}
        ipos={ipos.map((i) => ({ slug: i._id, label: `${i.name} (${i.isDemo ? "demo" : i.status})` }))} />
    </div>
  );
}
