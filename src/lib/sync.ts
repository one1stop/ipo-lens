import type { Collection } from "mongodb";
import { fetchCatalogue, fetchDetails } from "./chittorgarh";
import { collections } from "./db";
import { FeedError, pause } from "./fetching";
import { istNow } from "./format";
import { fetchCategories, fetchIpos } from "./investorgain";
import type { DataSource, Ipo, Reading } from "./types";

export type SourceId = "investorgain" | "chittorgarh";
const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** Every 5 minutes from 10 am to 7 pm IST, when bids and GMP move, and every 15 otherwise. */
export const intervalMs = (now: Date) => (istNow(now).hour >= 10 && istNow(now).hour < 19 ? 5 : 15) * MINUTE;
const BLOCKED_UNTIL = new Date("9999-01-01"); // cleared only by a successful `npm run sync`

type Result = { state: "ok"; count: number } | { state: "skipped" } | { state: "error" | "blocked"; message: string };
interface Options { force?: boolean; now?: Date; fetcher?: typeof fetch }

/** Adds a reading when the value changed, and at least once per IST day while quoted. */
async function record(col: Collection<Reading>, ipos: Ipo[], pick: (i: Ipo) => number | null, at: Date) {
  const ids = ipos.map((i) => i._id);
  const latest = new Map(
    (await col.aggregate<{ _id: string; value: number | null; at: Date }>([
      { $match: { ipoId: { $in: ids } } },
      { $sort: { ipoId: 1, at: 1 } },
      { $group: { _id: "$ipoId", value: { $last: "$value" }, at: { $last: "$at" } } },
    ]).toArray()).map((r) => [r._id, r]),
  );
  const rows = ipos.flatMap((ipo): Reading[] => {
    if (ipo.status === "listed" && latest.has(ipo._id)) return [];
    const value = pick(ipo);
    const last = latest.get(ipo._id);
    if (value === null && (last?.value ?? null) === null) return [];
    if (last?.value === value && istNow(last.at).date === istNow(at).date) return [];
    return [{ ipoId: ipo._id, value, at, source: ipo.source.name, entryMethod: "feed" }];
  });
  if (rows.length) await col.insertMany(rows);
}

export async function saveIpos(ipos: Ipo[], at: Date) {
  const c = await collections();
  // $set keeps details from the other source.
  await c.ipos.bulkWrite(ipos.map(({ _id, ...rest }) => ({ updateOne: { filter: { _id }, update: { $set: rest }, upsert: true } })));
  await record(c.gmp, ipos, (i) => i.gmpPaise, at);
  await record(c.subscription, ipos, (i) => i.subscriptionTimes, at);
}

export async function getSource(id: SourceId = "investorgain"): Promise<DataSource> {
  const { sources } = await collections();
  return (await sources.findOne({ _id: id })) ?? { _id: id, state: "never", nextAllowedAt: new Date(0), lastSuccessAt: null, lastError: null };
}

/**
 * Runs a job if the interval has passed for that source. The claim is atomic, so many
 * visitors or servers still cause a single run. `force` is for the manual script.
 */
async function runIfDue(id: SourceId, { force = false, now = new Date() }: Options, job: (source: DataSource) => Promise<number>): Promise<Result> {
  const { sources } = await collections();
  await sources.updateOne(
    { _id: id },
    { $setOnInsert: { state: "never", nextAllowedAt: new Date(0), lastSuccessAt: null, lastError: null } },
    { upsert: true },
  );
  const claimed = await sources.findOneAndUpdate(
    { _id: id, ...(!force && { nextAllowedAt: { $lte: now } }) },
    { $set: { nextAllowedAt: new Date(now.getTime() + intervalMs(now)) } },
  );
  if (!claimed) return { state: "skipped" };
  try {
    const count = await job(claimed);
    await sources.updateOne({ _id: id }, { $set: { state: "ok", lastSuccessAt: now, lastError: null } });
    return { state: "ok", count };
  } catch (e) {
    const blocked = e instanceof FeedError && e.blocked;
    const message = e instanceof FeedError ? e.message : "Could not save the data";
    if (!(e instanceof FeedError)) console.error("[sync]", id, e);
    const state = blocked ? "blocked" : "error";
    await sources.updateOne({ _id: id }, { $set: { state, lastError: message, nextAllowedAt: blocked ? BLOCKED_UNTIL : new Date(now.getTime() + 15 * MINUTE) } });
    return { state, message };
  }
}

/** GMP and live subscription for every current IPO: two requests. */
export function syncIfDue(options: Options = {}): Promise<Result> {
  const { now = new Date(), fetcher = fetch } = options;
  return runIfDue("investorgain", { ...options, now }, async () => {
    const ipos = await fetchIpos(now, fetcher);
    let categories: Awaited<ReturnType<typeof fetchCategories>> | undefined;
    let failure: unknown;
    try {
      await pause();
      categories = await fetchCategories(now, fetcher);
    } catch (e) {
      failure = e; // still save the GMP we already have
    }
    await saveIpos(ipos.map((i) => {
      const found = categories?.get(i._id.match(/\d+$/)![0]);
      return found ? { ...i, ...found } : i;
    }), now);
    if (failure) throw failure;
    return ipos.length;
  });
}

/** Whether an IPO's detail page is worth fetching again. */
export function detailsDue(ipo: Pick<Ipo, "status" | "close" | "details">, now: Date): boolean {
  if (!ipo.details) return true;
  const age = now.getTime() - ipo.details.source.fetchedAt.getTime();
  if (ipo.status === "open") return age > HOUR;
  if (ipo.status === "upcoming") return age > 24 * HOUR;
  if (ipo.status === "listed") return false;
  // Closed: keep checking until the final bid book appears.
  const at = ipo.details.bids && istNow(ipo.details.bids.at);
  const final = at && ipo.close && (at.date > ipo.close || (at.date === ipo.close && at.hour >= 17));
  return !final && age > HOUR;
}

const PRIORITY = { open: 0, closed: 1, upcoming: 2, listed: 3 };

/** Reservation, applications, sellers and financials, a few pages at a time. */
export function syncDetailsIfDue({ limit = 3, onPage, ...options }: Options & { limit?: number; onPage?: (name: string) => void } = {}): Promise<Result> {
  const { now = new Date(), fetcher = fetch } = options;
  return runIfDue("chittorgarh", { ...options, now }, async (source) => {
    const { ipos, sources } = await collections();
    const unmatched = await ipos.find({ isDemo: false, detailsUrl: { $exists: false } }, { projection: { open: 1 } }).toArray();
    if (unmatched.length && (options.force || !source.catalogueAt || now.getTime() - source.catalogueAt.getTime() > 24 * HOUR)) {
      const catalogue = await fetchCatalogue(now, fetcher);
      const updates = unmatched.flatMap(({ _id, open }) => {
        const hit = catalogue.get(_id.replace(/-\d+$/, ""));
        // Both sites must agree on the opening date, in case a name is reused.
        return hit && (!open || !hit.open || open === hit.open) ? [{ updateOne: { filter: { _id }, update: { $set: { detailsUrl: hit.url } } } }] : [];
      });
      if (updates.length) await ipos.bulkWrite(updates);
      await sources.updateOne({ _id: "chittorgarh" }, { $set: { catalogueAt: now } });
    }
    const due = (await ipos.find({ isDemo: false, detailsUrl: { $exists: true } }).toArray())
      .filter((i) => detailsDue(i, now))
      .sort((a, b) => Number(!!a.details) - Number(!!b.details) || PRIORITY[a.status] - PRIORITY[b.status])
      .slice(0, limit);
    let failure: FeedError | undefined;
    let saved = 0;
    for (const ipo of due) {
      await pause();
      try {
        const details = await fetchDetails(ipo.detailsUrl!, now, fetcher);
        await ipos.updateOne({ _id: ipo._id }, { $set: { details } });
        saved++;
        onPage?.(ipo.name);
      } catch (e) {
        if (!(e instanceof FeedError) || e.blocked) throw e;
        failure = e; // one bad page should not stop the others
      }
    }
    if (failure && !saved) throw failure;
    return saved;
  });
}
