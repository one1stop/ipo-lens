"use client";
import { useRouter } from "next/navigation";

export function IpoPicker({ slug, ipos }: { slug: string; ipos: { slug: string; label: string }[] }) {
  const router = useRouter();
  return (
    <div className="rounded-2xl bg-card p-4">
      <label htmlFor="ipo">IPO</label>
      <select id="ipo" className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base" value={slug} onChange={(e) => router.push(`/allotment?ipo=${e.target.value}`)}>
        {ipos.map((i) => <option key={i.slug} value={i.slug}>{i.label}</option>)}
      </select>
    </div>
  );
}
