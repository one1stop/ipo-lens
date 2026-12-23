import { createHash, timingSafeEqual } from "node:crypto";
import { syncDetailsIfDue, syncIfDue } from "@/lib/sync";

export const maxDuration = 60;
const digest = (s: string) => createHash("sha256").update(s).digest();

/** For a scheduler: keeps data fresh when nobody is visiting. Obeys the same 15-minute limit. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response(null, { status: 404 });
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  const live = await syncIfDue();
  const details = await syncDetailsIfDue();
  const failed = [live, details].some((r) => r.state === "error" || r.state === "blocked");
  return Response.json({ live: live.state, details: details.state }, { status: failed ? 502 : 200, headers: { "Cache-Control": "no-store" } });
}
