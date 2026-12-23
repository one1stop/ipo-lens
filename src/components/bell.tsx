import Link from "next/link";
import { BellDot } from "@/components/alert-list";
import { buildAlerts } from "@/lib/alerts";
import { loadIpos, loadPreviousGmp } from "@/lib/ipos";

export const BellIcon = () => <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4" /></svg>;

async function today() {
  try {
    const ipos = await loadIpos();
    return buildAlerts(ipos, await loadPreviousGmp(ipos.map((i) => i._id)));
  } catch {
    return []; // the page itself reports a database problem
  }
}

export async function Bell() {
  const alerts = await today();
  return (
    <Link href="/alerts" className="relative flex size-11 items-center justify-center rounded-lg" aria-label="Alerts">
      <BellIcon /><BellDot ids={alerts.map((a) => a.id)} />
    </Link>
  );
}
