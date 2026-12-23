import { MongoClient, type Db } from "mongodb";
import type { Application, AuditEntry, DataSource, Ipo, MailStatus, PanRecord, Reading } from "./types";

const cache = globalThis as unknown as { ipoLensClient?: MongoClient; ipoLensIndexes?: Promise<unknown> };

export class ConfigError extends Error {}

function client(): MongoClient {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new ConfigError("MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.");
  return (cache.ipoLensClient ??= new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 }));
}

/** The driver connects on first use. */
export const rawDb = (): Db => client().db(process.env.MONGODB_DB || "ipo_lens");

export async function collections() {
  const db = rawDb();
  const c = {
    ipos: db.collection<Ipo>("ipos"),
    gmp: db.collection<Reading>("gmp_entries"),
    subscription: db.collection<Reading>("subscription_snapshots"),
    sources: db.collection<DataSource>("data_sources"),
    pans: db.collection<PanRecord>("pan_accounts"),
    applications: db.collection<Application>("applications"),
    audit: db.collection<AuditEntry>("audit_log"),
    mail: db.collection<MailStatus>("mail_status"),
  };
  cache.ipoLensIndexes ??= Promise.all([
    c.ipos.createIndex({ close: -1 }),
    c.pans.createIndex({ userId: 1, hash: 1 }, { unique: true }),
    c.applications.createIndex({ userId: 1, panId: 1, ipoId: 1 }, { unique: true }),
    c.gmp.createIndex({ ipoId: 1, at: 1 }, { unique: true }),
    c.subscription.createIndex({ ipoId: 1, at: 1 }, { unique: true }),
  ]).catch((e) => {
    cache.ipoLensIndexes = undefined;
    throw e;
  });
  await cache.ipoLensIndexes;
  return c;
}

export async function closeDb() {
  await cache.ipoLensClient?.close();
  cache.ipoLensClient = cache.ipoLensIndexes = undefined;
}
