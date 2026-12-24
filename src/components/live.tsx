"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

/** Keeps an open page current: every minute while it is on screen, and sooner when new data is on its way. */
export function AutoRefresh({ soon }: { soon: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      router.refresh();
    };
    const back = () => Date.now() - last > 60_000 && refresh();
    const id = setInterval(refresh, soon ? 12_000 : 60_000);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [router, soon]);
  return null;
}

const everySecond = (tick: () => void) => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
};
const DAY = 86_400;

/** Ticks down to `at`. Turns marigold in the last 24 hours. Screen readers get `spoken` instead of every tick. */
export function Countdown({ label, done, spoken, at, now }: { label: string; done: string; spoken: string; at: number; now: number }) {
  // The server's clock is used for the first paint, so the page and the browser agree.
  const second = useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000), () => Math.floor(now / 1000));
  const left = Math.floor(at / 1000) - second;
  if (left <= 0) return <p className="font-semibold">{done}</p>;
  const days = Math.floor(left / DAY);
  const parts: [number, string][] = [
    ...(days ? [[days, "d"] as [number, string]] : []),
    [Math.floor((left % DAY) / 3600), "h"], [Math.floor((left % 3600) / 60), "m"], [left % 60, "s"],
  ];
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-muted" aria-hidden>{label}</span>
      <span className="sr-only">{spoken}</span>
      <span className="flex gap-1" aria-hidden data-testid="countdown">
        {parts.map(([value, unit]) => (
          <span key={unit} className={`min-w-11 rounded-lg px-1.5 py-1 text-center ${left < DAY ? "bg-hot text-hot-ink" : "bg-brand-soft text-brand"}`}>
            <b>{String(value).padStart(2, "0")}</b><span className="ml-px text-xs">{unit}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

const SHARE = "M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v9h14v-9h-1";
const TICK = "M5 12.5l4.5 4.5L19 7.5";

/** Opens the phone's share sheet, or copies the link where there isn't one. */
export function ShareButton({ name, path, className }: { name: string; path: string; className: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = new URL(path, location.origin).href;
    if (navigator.share) return navigator.share({ title: `${name} IPO`, url }).catch(() => {}); // closed without sharing
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      prompt("Copy this link", url);
    }
  };
  return (
    <button type="button" onClick={share} aria-label={`Share ${name}`} className={className}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={copied ? TICK : SHARE} /></svg>
      <span role="status" className={copied ? "text-sm font-semibold" : "sr-only"}>{copied ? "Link copied" : ""}</span>
    </button>
  );
}
