"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "IPOs", icon: "M4 19V11M10 19V5M16 19v-6M21 19H3", active: (p: string) => p === "/" || p.startsWith("/ipo") },
  { href: "/gmp", label: "GMP", icon: "M3 17l6-6 4 4 8-9M15 6h6v6", active: (p: string) => p === "/gmp" },
  { href: "/chances", label: "Chances", icon: "M19 5 5 19M7 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z", active: (p: string) => p === "/chances" },
  { href: "/allotment", label: "Allotment", needsLogin: true, icon: "M5 4h14v17l-3-2-4 2-4-2-3 2zM9 11l2 2 4-4", active: (p: string) => p === "/allotment" },
  { href: "/account", label: "Account", needsLogin: true, icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0", active: (p: string) => p.startsWith("/account") },
];

/** Bottom bar on phones, inline links on wider screens. */
export function Nav({ account }: { account: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:static sm:gap-1 sm:border-0 sm:bg-transparent">
      {ITEMS.filter((i) => account || !i.needsLogin).map(({ href, label, icon, active }) => (
        <Link key={href} href={href} aria-current={active(path) ? "page" : undefined}
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand sm:min-h-11 sm:flex-row sm:gap-2 sm:rounded-lg sm:px-3 sm:text-base sm:text-field-muted sm:aria-[current=page]:bg-field-line sm:aria-[current=page]:text-field-ink">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
