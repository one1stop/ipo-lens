import { randomUUID } from "node:crypto";
import { collections } from "./db";
import { syncDetailsIfDue, syncIfDue, type SourceId } from "./sync";
import type { AuditEntry } from "./types";

/** Admins must also be in ALLOWED_EMAILS, which getUser checks. Nobody is an admin by default. */
export function isAdmin(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}

/** Smallest gap between two manual refreshes of one source. */
export const REFRESH_GAP_MS = 2 * 60_000;

async function log(by: string, action: string) {
  await (await collections()).audit.insertOne({ _id: randomUUID(), at: new Date(), by, action });
}
export async function recentActions(): Promise<AuditEntry[]> {
  return (await collections()).audit.find().sort({ at: -1 }).limit(20).toArray();
}

export async function refreshSource(by: string, id: SourceId, now = new Date(), fetcher?: typeof fetch): Promise<string | null> {
  const { sources } = await collections();
  // Claiming the slot first keeps two quick taps from causing two runs.
  const claimed = await sources.updateOne(
    { _id: id, $or: [{ lastManualAt: { $exists: false } }, { lastManualAt: { $lte: new Date(now.getTime() - REFRESH_GAP_MS) } }] },
    { $set: { lastManualAt: now } },
  );
  if (!claimed.matchedCount && (await sources.countDocuments({ _id: id }))) return "Refreshed less than 2 minutes ago. Wait a moment, so we don't overload the source.";
  const result = await (id === "investorgain" ? syncIfDue : syncDetailsIfDue)({ force: true, now, ...(fetcher && { fetcher }) });
  await log(by, `Refreshed ${id}: ${result.state}`);
  return result.state === "ok" ? null : "message" in result ? `${result.message}. Don't keep retrying if the source is blocking us.` : "Nothing to refresh.";
}

/** Sets the GMP by hand. An empty value means "not quoted". */
export async function correctGmp(by: string, ipoId: string, input: string): Promise<string | null> {
  const text = input.trim();
  const rupees = Number(text);
  if (text && (!Number.isFinite(rupees) || Math.abs(rupees) > 100_000)) return "Enter the GMP in rupees, such as 12.5 or -3.";
  const { ipos } = await collections();
  const ipo = await ipos.findOneAndUpdate({ _id: ipoId }, { $set: { manualGmp: { paise: text ? Math.round(rupees * 100) : null, at: new Date() } } }, { projection: { name: 1 } });
  if (!ipo) return "That IPO no longer exists.";
  await log(by, `Set GMP for ${ipo.name} to ${text ? `₹${rupees}` : "not quoted"}`);
  return null;
}

export async function clearCorrection(by: string, ipoId: string): Promise<string | null> {
  const ipo = await (await collections()).ipos.findOneAndUpdate({ _id: ipoId }, { $unset: { manualGmp: "" } }, { projection: { name: 1 } });
  if (ipo) await log(by, `Went back to the feed's GMP for ${ipo.name}`);
  return null;
}
