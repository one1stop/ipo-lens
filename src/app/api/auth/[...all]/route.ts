import { authEnabled, getAuth } from "@/lib/auth";

const handler = (req: Request) => authEnabled() ? getAuth().handler(req) : new Response(null, { status: 404 });
export { handler as GET, handler as POST };
