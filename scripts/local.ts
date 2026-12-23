// Runs the app on a throwaway in-memory MongoDB, without Atlas. Data is lost when it stops.
// --test-data loads made-up records and never contacts outside sites.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";

const mode = process.argv[2] === "start" ? "start" : "dev";
const port = process.argv.find((a) => a.startsWith("--port="))?.slice(7) ?? "3000";
const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
Object.assign(process.env, {
  MONGODB_URI: mongo.getUri(), MONGODB_DB: "ipo_lens_local", BETTER_AUTH_SECRET: randomBytes(32).toString("base64"), PAN_KEY: randomBytes(32).toString("base64"),
  BETTER_AUTH_URL: `http://localhost:${port}`, ALLOWED_EMAILS: "", ADMIN_EMAILS: "admin@example.com", SMTP_URL: "", GMAIL_USER: "", GMAIL_APP_PASSWORD: "", LOCAL_TEST_MODE: "1",
});

const { closeDb, collections } = await import("@/lib/db");
const { seedDemo } = await import("@/lib/demo");
await seedDemo();
if (process.argv.includes("--test-data")) {
  const { testRows } = await import("../tests/feed-fixture");
  const { parseRow } = await import("@/lib/investorgain");
  const { saveIpos } = await import("@/lib/sync");
  const now = new Date();
  await saveIpos(testRows(now).flatMap((r) => parseRow(r, now) ?? []), now);
  await (await collections()).sources.insertMany(["investorgain", "chittorgarh"].map((_id) => ({
    _id, state: "ok" as const, nextAllowedAt: new Date("9999-01-01"), lastSuccessAt: now, lastError: null,
  })));
}
await closeDb();

const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, "-p", port], { stdio: ["inherit", "pipe", "pipe"] });
// Browser tests read the made-up login code here, and check that no PAN is ever logged.
const log = process.argv.includes("--test-data") ? createWriteStream(join(tmpdir(), "ipo-lens-e2e.log")) : null;
for (const [from, to] of [[app.stdout, process.stdout], [app.stderr, process.stderr]] as const) {
  from.pipe(to);
  if (log) from.on("data", (d) => log.write(d));
}
const stop = async () => {
  app.kill();
  await mongo.stop();
  process.exit();
};
app.on("exit", stop);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
