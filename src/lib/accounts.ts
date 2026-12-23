import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import { collections } from "./db";
import { decryptPan, encryptPan, maskPan, normalisePan, panHash } from "./pan";
import type { Application } from "./types";

/** Every function takes the signed-in user's id and only touches that user's records. */
export const MAX_PANS = 20;
export interface PanView { id: string; nickname: string; masked: string }

const nickname = z.string().trim().min(1).max(40);

export async function addPan(userId: string, input: { nickname: string; pan: string; consent: boolean }): Promise<string | null> {
  const name = nickname.safeParse(input.nickname);
  if (!name.success) return "Enter a name of up to 40 characters.";
  const pan = normalisePan(input.pan);
  if (!pan) return "That doesn't look like a PAN. It should be like ABCPE1234F.";
  if (!input.consent) return "Confirm that you have the PAN holder's permission.";
  const { pans } = await collections();
  if ((await pans.countDocuments({ userId })) >= MAX_PANS) return `You can save up to ${MAX_PANS} PANs.`;
  const now = new Date();
  try {
    await pans.insertOne({ _id: randomUUID(), userId, nickname: name.data, encrypted: encryptPan(pan, userId), hash: panHash(userId, pan), consentAt: now, createdAt: now });
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) return "You've already saved this PAN.";
    throw e;
  }
  return null;
}

export async function listPans(userId: string): Promise<PanView[]> {
  const { pans } = await collections();
  const rows = await pans.find({ userId }).sort({ createdAt: 1 }).toArray();
  return rows.map((p) => {
    let masked = "Can't be read. Was PAN_KEY changed?";
    try {
      masked = maskPan(decryptPan(p.encrypted, userId));
    } catch { /* keep the message; never log PAN records */ }
    return { id: p._id, nickname: p.nickname, masked };
  });
}

export async function revealPan(userId: string, id: string): Promise<string | null> {
  const { pans } = await collections();
  const row = await pans.findOne({ _id: id, userId });
  return row && decryptPan(row.encrypted, userId);
}

/** Removes the PAN and its applications. */
export async function deletePan(userId: string, id: string) {
  const { pans, applications } = await collections();
  await applications.deleteMany({ userId, panId: id });
  await pans.deleteOne({ _id: id, userId });
}

export async function deleteAll(userId: string) {
  const { pans, applications } = await collections();
  await applications.deleteMany({ userId });
  await pans.deleteMany({ userId });
}

const applicationSchema = z.object({
  panId: z.string().max(60),
  ipoId: z.string().max(200),
  category: z.enum(["Retail", "Individual", "sNII", "bNII", "Employee", "Shareholder"]),
  shares: z.number().int().min(1).max(100_000_000),
  status: z.enum(["waiting", "allotted", "not_allotted"]),
  sharesAllotted: z.number().int().min(0).max(100_000_000),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;

export async function saveApplication(userId: string, input: ApplicationInput): Promise<string | null> {
  const parsed = applicationSchema.safeParse(input);
  if (!parsed.success) return "Check the number of shares. It must be a whole number.";
  const { panId, ipoId, ...rest } = parsed.data;
  if (rest.status === "allotted" && (rest.sharesAllotted < 1 || rest.sharesAllotted > rest.shares)) return "Shares allotted must be between 1 and the number applied for.";
  if (rest.status !== "allotted") rest.sharesAllotted = 0;
  const c = await collections();
  const [pan, ipo] = await Promise.all([c.pans.findOne({ _id: panId, userId }), c.ipos.findOne({ _id: ipoId }, { projection: { name: 1, pricePaise: 1 } })]);
  if (!pan || !ipo) return "We couldn't find that PAN or IPO. Reload and try again.";
  const now = new Date();
  await c.applications.updateOne(
    { userId, panId, ipoId }, // one application per PAN per IPO
    { $set: { ...rest, ipoName: ipo.name, pricePaise: ipo.pricePaise, updatedAt: now }, $setOnInsert: { _id: randomUUID(), createdAt: now } },
    { upsert: true },
  );
  return null;
}

export async function deleteApplication(userId: string, panId: string, ipoId: string) {
  await (await collections()).applications.deleteOne({ userId, panId, ipoId });
}

export async function listApplications(userId: string, ipoId?: string): Promise<Application[]> {
  return (await collections()).applications.find({ userId, ...(ipoId && { ipoId }) }).sort({ createdAt: -1 }).limit(2000).toArray();
}

/** Allotments as a share of known results. Null until there is a result. */
export function successRate(list: Pick<Application, "status">[]): { won: number; decided: number } | null {
  const decided = list.filter((a) => a.status !== "waiting");
  return decided.length ? { won: decided.filter((a) => a.status === "allotted").length, decided: decided.length } : null;
}
