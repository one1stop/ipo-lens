import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-3 py-10 text-center">
      <h1 className="pt-6 text-2xl font-bold">Page not found</h1>
      <p>This IPO or page doesn&apos;t exist.</p>
      <Link href="/" className="inline-flex min-h-11 items-center text-brand underline">See all IPOs</Link>
    </div>
  );
}
