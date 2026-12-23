// npm run seed:demo            adds the DEMO IPO
// npm run seed:demo -- --remove  takes it out
import { closeDb } from "@/lib/db";
import { removeDemo, seedDemo } from "@/lib/demo";

try {
  const remove = process.argv.includes("--remove");
  await (remove ? removeDemo() : seedDemo());
  console.log(remove ? "Demo IPO removed." : "Demo IPO added.");
} catch (e) {
  console.error("Failed:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await closeDb();
}
