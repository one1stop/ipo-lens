"use client";
import { useState, useTransition } from "react";
import { clearCorrection, correctGmp, refreshSource } from "@/app/admin/actions";

const field = "mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base";
const primary = "min-h-11 rounded-lg bg-brand px-4 font-semibold text-on-brand disabled:opacity-60";

function useAction() {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const run = (job: () => Promise<string | null>, done: string) => start(async () => {
    const problem = await job().catch(() => "Could not reach the server. Try again.");
    setMessage(problem ? { text: problem, bad: true } : { text: done, bad: false });
  });
  return { busy, run, note: message && <p role={message.bad ? "alert" : "status"} className={message.bad ? "text-loss" : "text-muted"}>{message.text}</p> };
}

export function RefreshButton({ id }: { id: string }) {
  const { busy, run, note } = useAction();
  return <div className="space-y-2"><button className={primary} disabled={busy} onClick={() => run(() => refreshSource(id), "Refreshed.")}>{busy ? "Refreshing" : "Refresh now"}</button>{note}</div>;
}

export function GmpForm({ ipos }: { ipos: { id: string; name: string }[] }) {
  const { busy, run, note } = useAction();
  const [id, setId] = useState(ipos[0]?.id ?? "");
  const [value, setValue] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => correctGmp(id, value), "Saved. It stays until you remove it."); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="fix-ipo">IPO</label><select id="fix-ipo" className={field} value={id} onChange={(e) => setId(e.target.value)}>{ipos.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
        <div><label htmlFor="fix-gmp">Correct GMP (₹)</label><input id="fix-gmp" className={field} inputMode="text" value={value} onChange={(e) => setValue(e.target.value)} maxLength={10} aria-describedby="fix-help" /><p id="fix-help" className="mt-1 text-sm text-muted">Leave empty for &quot;not quoted&quot;</p></div>
      </div>
      <button className={primary} disabled={busy || !id}>{busy ? "Saving" : "Use this GMP"}</button>{note}
    </form>
  );
}

export function RemoveCorrection({ id, name }: { id: string; name: string }) {
  const { busy, run, note } = useAction();
  return <><button className="min-h-11 text-brand underline" disabled={busy} aria-label={`Remove correction for ${name}`} onClick={() => run(() => clearCorrection(id), "Removed.")}>Remove</button>{note}</>;
}
