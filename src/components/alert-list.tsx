"use client";
import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { Alert } from "@/lib/alerts";

const KEY = "ipo-lens-seen", EVENT = "ipo-lens-seen";
const subscribe = (f: () => void) => {
  window.addEventListener(EVENT, f);
  window.addEventListener("storage", f);
  return () => { window.removeEventListener(EVENT, f); window.removeEventListener("storage", f); };
};
const read = () => {
  try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; }
};
function useSeen(): Set<string> | null {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    if (raw === null) return null;
    try { return new Set<string>(JSON.parse(raw)); } catch { return new Set<string>(); }
  }, [raw]);
}

/** Count of alerts this device has not shown yet. */
export function BellDot({ ids }: { ids: string[] }) {
  const seen = useSeen();
  const fresh = seen ? ids.filter((i) => !seen.has(i)).length : 0;
  return fresh ? <span className="absolute right-0 top-0 min-w-5 rounded-full bg-hot px-1 text-center text-xs font-bold leading-5 text-hot-ink">{fresh}<span className="sr-only"> new</span></span> : null;
}

export function AlertList({ alerts }: { alerts: Alert[] }) {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(alerts.map((a) => a.id))); // ids are per day, so older ones can go
      window.dispatchEvent(new Event(EVENT));
    } catch { /* private browsing: the count just stays */ }
  }, [alerts]);
  return (
    <ul aria-label="Today's alerts" className="divide-y divide-line rounded-2xl bg-card">
      {alerts.map((a) => (
        <li key={a.id}>
          <Link href={a.href} className="block p-4">
            <span className={`rounded px-1.5 text-sm font-semibold ${a.kind === "closing" ? "bg-hot text-hot-ink" : "bg-brand-soft text-brand"}`}>{a.label}</span>
            <span className="mt-1.5 block text-lg font-bold leading-snug">{a.title}</span>
            <span className="block text-muted">{a.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
