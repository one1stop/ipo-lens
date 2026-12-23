import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GmpForm, RefreshButton, RemoveCorrection } from "@/components/admin";
import { Facts, Hero, Missing, Section } from "@/components/ui";
import { isAdmin, recentActions } from "@/lib/admin";
import { authEnabled, getUser } from "@/lib/auth";
import { istDateTime, rupees } from "@/lib/format";
import { loadIpos } from "@/lib/ipos";
import { getMailStatus, mailer } from "@/lib/mail";
import { getSource } from "@/lib/sync";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const SOURCES = [["investorgain", "InvestorGain", "GMP, prices, dates and live subscription"], ["chittorgarh", "Chittorgarh", "Reservation, applications, sellers and financials"]] as const;
const STATE = { ok: "Working", error: "Last try failed", blocked: "Blocking us", never: "Not used yet" };

export default async function AdminPage() {
  const user = authEnabled() ? await getUser() : null;
  if (!user || !isAdmin(user.email)) notFound(); // don't reveal that the page exists
  const [sources, ipos, actions, mail] = await Promise.all([Promise.all(SOURCES.map(([id]) => getSource(id))), loadIpos(), recentActions(), getMailStatus()]);
  const mailReady = mailer() !== null;
  const real = ipos.filter((i) => !i.isDemo), current = real.filter((i) => i.status !== "listed"), fixed = real.filter((i) => i.gmpByHand);
  const undetailed = real.filter((i) => !i.details).length;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Hero title="Admin" lead={`${real.length} IPOs saved, ${undetailed} without full details.`} />
      <Section title="Login emails">
        {!mailReady ? <p className="text-loss">Email is not set up, so login codes are not being sent.</p> : (
          <>
            {mail?.lastError && <p role="alert" className="mb-3 text-loss">Login codes are failing ({mail.failures} since the last success). {mail.lastError}</p>}
            <Facts items={[["Status", <span key="s" className={mail?.lastError ? "text-loss" : mail ? "text-gain" : "text-muted"}>{mail?.lastError ? "Last try failed" : mail ? "Working" : "Not used yet"}</span>],
              ["Last sent", mail?.lastSentAt ? istDateTime(mail.lastSentAt) : "Never"], ["Last failure", mail?.lastFailedAt ? istDateTime(mail.lastFailedAt) : "None"]]} />
          </>
        )}
      </Section>
      {SOURCES.map(([id, name, what], i) => {
        const s = sources[i]!;
        return (
          <Section key={id} title={name}>
            <p className="mb-3 text-muted">{what}</p>
            <Facts items={[["Status", <span key="s" className={s.state === "ok" ? "text-gain" : "text-loss"}>{STATE[s.state]}</span>], ["Last success", s.lastSuccessAt ? istDateTime(s.lastSuccessAt) : "Never"],
              ["Next automatic refresh", s.state === "blocked" ? "Stopped" : s.nextAllowedAt.getTime() ? `After ${istDateTime(s.nextAllowedAt)}` : "Next visit"]]} />
            {s.lastError && <p className="mt-3 text-loss">{s.lastError}</p>}
            {s.state === "blocked" && <p className="mt-3">Automatic refreshes stay off until a manual one works. Wait a few hours before trying.</p>}
            <div className="mt-4"><RefreshButton id={id} /></div>
          </Section>
        );
      })}
      <Section title="Correct a GMP">
        {current.length ? <GmpForm ipos={current.map((i) => ({ id: i._id, name: i.name }))} /> : <Missing>There are no current IPOs.</Missing>}
        {fixed.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {fixed.map((i) => <li key={i._id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span>{i.name}: {i.gmpPaise === null ? "not quoted" : rupees(i.gmpPaise)}</span><RemoveCorrection id={i._id} name={i.name} /></li>)}
          </ul>
        )}
      </Section>
      <Section title="Recent admin actions">
        {actions.length ? <ul className="space-y-2">{actions.map((a) => <li key={a._id}>{a.action} <span className="block text-sm text-muted break-words">{istDateTime(a.at)}, {a.by}</span></li>)}</ul> : <Missing>None yet.</Missing>}
      </Section>
    </div>
  );
}
