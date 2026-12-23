// Fetches everything that is due, now. Also clears a "blocked" state if the source responds again.
import { closeDb } from "@/lib/db";
import { syncDetailsIfDue, syncIfDue } from "@/lib/sync";

try {
  const live = await syncIfDue({ force: true });
  console.log("GMP and subscription:", live);
  console.log("Details, one page every few seconds. The first run can take a few minutes.");
  const details = await syncDetailsIfDue({ force: true, limit: 60, onPage: (name) => console.log("  saved", name) });
  console.log("Details:", details);
  if (live.state !== "ok" || details.state !== "ok") process.exitCode = 1;
} catch (e) {
  console.error("Sync failed:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await closeDb();
}
