"use client";
import { useState, useTransition, type FormEvent } from "react";
import { addPan, deleteAll, deleteApplication, deletePan, revealPan, saveApplication } from "@/app/account/actions";
import type { PanView } from "@/lib/accounts";
import type { Application } from "@/lib/types";

const field = "mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base";
const primary = "min-h-11 w-full rounded-lg bg-brand px-4 font-semibold text-on-brand disabled:opacity-60";
const quiet = "min-h-11 rounded-lg px-2 text-brand underline disabled:opacity-60";
const OFFLINE = "Could not reach the server. Check your connection and try again.";

function useAction() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (job: () => Promise<string | null>, done?: () => void) => start(async () => {
    const problem = await job().catch(() => OFFLINE);
    setError(problem);
    if (!problem) done?.();
  });
  return { busy, error, run };
}
const Problem = ({ text }: { text: string | null }) => text && <p role="alert" className="text-loss">{text}</p>;

export function AddPan() {
  const { busy, error, run } = useAction();
  const [name, setName] = useState("");
  const [pan, setPan] = useState("");
  const [consent, setConsent] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => addPan(name, pan, consent), () => { setName(""); setPan(""); setConsent(false); });
  };
  return (
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <div><label htmlFor="nickname">Name</label><input id="nickname" className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="For example, Mum" required /></div>
      <div><label htmlFor="pan">PAN</label><input id="pan" className={`${field} uppercase`} value={pan} onChange={(e) => setPan(e.target.value)} maxLength={12} autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" required /></div>
      <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />This is my PAN, or I have the holder&apos;s permission to save it.</label>
      <Problem text={error} />
      <button className={primary} disabled={busy}>{busy ? "Saving" : "Save PAN"}</button>
      <p className="text-sm text-muted">PANs are encrypted before they are saved, and shown only in part.</p>
    </form>
  );
}

export function PanRow({ pan, count }: { pan: PanView; count: number }) {
  const { busy, error, run } = useAction();
  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><div className="font-medium break-words">{pan.nickname}</div><div className="text-sm text-muted">{pan.masked}</div></div>
        <button className={quiet} disabled={busy} aria-label={`Delete ${pan.nickname}`} onClick={() => {
          if (confirm(`Delete ${pan.nickname}'s PAN${count ? ` and ${count} saved application${count === 1 ? "" : "s"}` : ""}? This can't be undone.`)) run(() => deletePan(pan.id));
        }}>Delete</button>
      </div>
      <Problem text={error} />
    </li>
  );
}

export function DeleteEverything() {
  const { busy, error, run } = useAction();
  return (
    <>
      <button className="min-h-11 text-loss underline disabled:opacity-60" disabled={busy} onClick={() => {
        if (confirm("Delete all your PANs and applications? This can't be undone.")) run(deleteAll);
      }}>Delete all PANs and applications</button>
      <Problem text={error} />
    </>
  );
}

function CopyPan({ id, name }: { id: string; name: string }) {
  const [text, setText] = useState("Copy PAN");
  return (
    <button type="button" className={quiet} aria-label={`Copy PAN for ${name}`} onClick={async () => {
      const pan = await revealPan(id).catch(() => null);
      if (!pan) return setText("Couldn't copy");
      try {
        await navigator.clipboard.writeText(pan);
        setText("Copied");
      } catch {
        setText(pan); // copying is unavailable, so show it briefly instead
      }
      setTimeout(() => setText("Copy PAN"), 15_000);
    }}><span aria-live="polite">{text}</span></button>
  );
}

export interface Choice { category: Application["category"]; label: string; applyShares: number; winShares: number }
const STATUS = [["waiting", "Waiting"], ["allotted", "Allotted"], ["not_allotted", "Not allotted"]] as const;

export function ResultForm({ pan, ipoId, choices, saved }: {
  pan: PanView; ipoId: string; choices: Choice[]; saved: Pick<Application, "category" | "shares" | "status" | "sharesAllotted"> | null;
}) {
  const { busy, error, run } = useAction();
  const first = choices[0];
  const [category, setCategory] = useState(saved?.category ?? first?.category ?? "Retail");
  const [shares, setShares] = useState(String(saved?.shares ?? first?.applyShares ?? ""));
  const [status, setStatus] = useState<Application["status"]>(saved?.status ?? "waiting");
  const [allotted, setAllotted] = useState(String(saved?.sharesAllotted || first?.winShares || ""));
  const [note, setNote] = useState("");
  const id = (s: string) => `${s}-${pan.id}`;
  const touched = <T,>(set: (v: T) => void) => (v: T) => { set(v); setNote(""); };

  return (
    <li className="rounded-2xl bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 font-semibold break-words">{pan.nickname} <span className="block text-sm font-normal text-muted">{pan.masked}</span></h3>
        <CopyPan id={pan.id} name={pan.nickname} />
      </div>
      <form className="mt-3 grid grid-cols-2 gap-3" onSubmit={(e) => {
        e.preventDefault();
        run(() => saveApplication({ panId: pan.id, ipoId, category, shares: Number(shares), status, sharesAllotted: status === "allotted" ? Number(allotted) : 0 }), () => setNote("Saved"));
      }}>
        <div><label htmlFor={id("cat")}>Category</label>
          <select id={id("cat")} className={field} value={category} onChange={(e) => {
            const next = choices.find((c) => c.category === e.target.value);
            touched(setCategory)(e.target.value as Application["category"]);
            if (next?.applyShares) { setShares(String(next.applyShares)); setAllotted(String(next.winShares)); }
          }}>{choices.map((c) => <option key={c.category} value={c.category}>{c.label}</option>)}</select></div>
        <div><label htmlFor={id("shares")}>Shares applied</label><input id={id("shares")} className={field} type="number" inputMode="numeric" min={1} step={1} required value={shares} onChange={(e) => touched(setShares)(e.target.value)} /></div>
        <div><label htmlFor={id("status")}>Result</label>
          <select id={id("status")} className={field} value={status} onChange={(e) => touched(setStatus)(e.target.value as Application["status"])}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        {status === "allotted" && <div><label htmlFor={id("won")}>Shares allotted</label><input id={id("won")} className={field} type="number" inputMode="numeric" min={1} step={1} required value={allotted} onChange={(e) => touched(setAllotted)(e.target.value)} /></div>}
        <div className="col-span-2">
          <Problem text={error} />
          <button className={primary} disabled={busy}>{busy ? "Saving" : note || (saved ? "Update" : "Save")}</button>
          {saved && <button type="button" className={`${quiet} mt-1 w-full`} disabled={busy} onClick={() => { if (confirm(`Remove ${pan.nickname}'s application?`)) run(() => deleteApplication(pan.id, ipoId)); }}>Didn&apos;t apply? Remove it</button>}
        </div>
      </form>
    </li>
  );
}
