import { listApplications, listPans } from "@/lib/accounts";
import { authEnabled, getUser } from "@/lib/auth";

/** Downloads the user's own data. PANs stay masked, because the file is not encrypted. */
export async function GET() {
  const user = authEnabled() ? await getUser() : null;
  if (!user) return new Response("Sign in first", { status: 401 });
  const [pans, applications] = await Promise.all([listPans(user.id), listApplications(user.id)]);
  const names = new Map(pans.map((p) => [p.id, p]));
  const body = {
    email: user.email,
    pans: pans.map(({ nickname, masked }) => ({ nickname, pan: masked })),
    applications: applications.map((a) => ({
      account: names.get(a.panId)?.nickname, ipo: a.ipoName, category: a.category, shares: a.shares, priceRupees: a.pricePaise === null ? null : a.pricePaise / 100,
      status: a.status, sharesAllotted: a.sharesAllotted, updatedAt: a.updatedAt,
    })),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="ipo-lens-data.json"', "Cache-Control": "no-store" },
  });
}
