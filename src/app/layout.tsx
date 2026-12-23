import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Bell, BellIcon } from "@/components/bell";
import { Nav } from "@/components/nav";
import { RegisterServiceWorker } from "@/components/register-sw";
import { authEnabled } from "@/lib/auth";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "IPO Lens", template: "%s | IPO Lens" },
  description: "Indian IPO dates, subscription and grey market premium in one place.",
  robots: { index: false }, // private for now
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#2440d6" }, { media: "(prefers-color-scheme: dark)", color: "#1d2f9c" }] };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en-IN" className={figtree.variable}>
      <body className="font-sans antialiased">
        <header className="bg-field">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pt-3 text-field-ink">
            <Link href="/" className="mr-auto flex min-h-11 items-center gap-2 text-lg font-bold">
              <svg viewBox="0 0 32 32" className="size-6" aria-hidden><path d="M6 25v-7M16 25V8M26 25V13" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><circle cx="26" cy="5" r="3" fill="var(--hot)" /></svg>
              IPO Lens
            </Link>
            <Nav account={authEnabled()} />
            <Suspense fallback={<BellIcon />}><Bell /></Suspense>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-6">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-28 text-sm text-muted sm:pb-10">
          For information only, not investment advice. Check the offer document before you apply.
        </footer>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
