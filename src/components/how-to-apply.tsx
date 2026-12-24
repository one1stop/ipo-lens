/** What to enter in a broker or bank app. This app never places a bid. */
export function HowToApply({ lots, shares, price, amount, closes, mainboard }: { lots: number; shares: string; price: string; amount: string; closes: string; mainboard: boolean }) {
  return (
    <>
      <dl className="grid grid-cols-3 gap-3 rounded-xl bg-bg p-3">
        {[["Bid price", price], ["Quantity", `${shares} shares`], ["Money blocked", amount]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-bold">{v}</dd></div>)}
      </dl>
      <ol className="mt-4 list-decimal space-y-2 pl-5 marker:font-bold marker:text-brand">
        <li>Open your broker&apos;s app or your bank&apos;s net banking, and find this IPO.</li>
        <li>Enter {lots} {lots === 1 ? "lot" : "lots"}{mainboard ? " and choose the cut-off price" : ` at ${price}`}. This is the smallest application.</li>
        <li>Approve the UPI request that arrives. Do this before 5 pm on {closes}, or the bid won&apos;t count.</li>
      </ol>
      <p className="mt-3 text-sm text-muted">IPO Lens can&apos;t place a bid for you and never asks for your UPI PIN. Use one application per PAN. The money stays in your bank account unless you get shares.</p>
    </>
  );
}
