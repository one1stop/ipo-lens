import { count, istDateTime, times } from "@/lib/format";
import { Section } from "@/components/ui";
import { appliedText, appliedTimesText, applicationRows, compact, currentBids, margin, shareRows, type ShareRow } from "@/lib/subscription";
import type { Ipo } from "@/lib/types";

const NAMES: Record<ShareRow["key"], [string, string?]> = {
  qib: ["QIB", "Institutions"], nii: ["NII", "Above ₹2 lakh"], bnii: ["bNII", "Above ₹10 lakh"], snii: ["sNII", "₹2 to 10 lakh"], retail: ["Retail", "Up to ₹2 lakh"], others: ["Others"], total: ["Total"],
};

interface Line { id: string; name: string; note?: string; part?: boolean; cells: [string, string]; result: string }

function Demand({ label, second, lines, total }: { label: string; second: string; lines: Line[]; total?: Line }) {
  return (
    <table aria-label={label} className="mt-3 w-full text-[15px]">
      <thead><tr className="text-sm text-muted">{["Category", second, "Applied", "Times"].map((h, i) => <th key={h} scope="col" className={`pb-2 font-medium ${i ? "pl-2 text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
      <tbody>
        {[...lines, ...(total ? [total] : [])].map((l) => (
          <tr key={l.id} className={`border-t border-line ${l === total ? "font-bold" : ""}`}>
            <th scope="row" className={`py-2.5 text-left ${l.part ? "pl-4 font-medium" : "font-semibold"}`}>{l.name}{l.note && <span className="block whitespace-nowrap text-xs font-normal text-muted">{l.note}</span>}</th>
            {l.cells.map((c, i) => <td key={i} className="whitespace-nowrap py-2.5 pl-2 text-right">{c}</td>)}
            <td className="whitespace-nowrap py-2.5 pl-2 text-right font-bold">{l.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const AsOf = ({ at }: { at: Date }) => <span className="rounded-lg bg-brand-soft px-2 py-1 text-sm font-medium text-brand">{istDateTime(at)}</span>;

/** Shares bid for by category, from the newest figures available. */
export function SharesTable({ ipo }: { ipo: Ipo }) {
  const now = currentBids(ipo);
  if (!now) return null;
  const lines = shareRows(now.bids).map((r): Line => ({
    id: r.key, name: ipo.type === "SME" && r.key === "retail" ? "Individual" : NAMES[r.key][0], note: ipo.type === "SME" && !["bnii", "snii"].includes(r.key) ? undefined : NAMES[r.key][1],
    part: r.key === "bnii" || r.key === "snii", cells: [compact(r.offered), compact(r.applied)], result: times(r.times),
  }));
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Shares</h3><AsOf at={now.at} /></div>
      <Demand label="Shares" second="Offered" lines={lines.filter((l) => l.id !== "total")} total={lines.find((l) => l.id === "total")} />
      <p className="mt-3 text-sm text-muted">L = lakh, Cr = crore.{now.live && " Applied shares are worked out from the live times subscribed."}</p>
    </>
  );
}

export function Applications({ ipo }: { ipo: Ipo }) {
  const now = currentBids(ipo);
  const rows = applicationRows(ipo);
  const total = ipo.details?.bids?.totalApplications;
  if (!now || (!rows.length && !total)) return null;
  const sme = ipo.type === "SME";
  const off = Math.max(0, ...rows.map(margin));
  return (
    <Section title="Applications">
      {total && <p><span className="text-3xl font-bold">{count(total)}</span> <span className="text-muted">in total, last counted {istDateTime(ipo.details!.bids!.at)}</span></p>}
      {!!rows.length && (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Estimates</h3><AsOf at={now.at} /></div>
          <Demand label="Applications by category" second="Reserved" lines={rows.map((r) => ({
            id: r.category, name: r.category, note: r.category === "bNII" ? NAMES.bnii[1] : r.category === "sNII" ? (sme ? "Up to ₹10 lakh" : NAMES.snii[1]) : r.category === "Retail" ? NAMES.retail[1] : undefined,
            cells: [compact(r.reserved), appliedText(r)], result: appliedTimesText(r),
          }))} />
          <p className="mt-3 text-sm text-muted">
            {"Only the total is published. We work out each category from the shares bid and its smallest allowed application. ≤ means at most."}
            {off > 0 && ` ~ is accurate to about ${off}%.`}
          </p>
        </>
      )}
    </Section>
  );
}
