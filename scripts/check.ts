// Tests the database and email settings. Never prints passwords or addresses, and sends no email.
import { closeDb, collections } from "@/lib/db";
import { mailer } from "@/lib/mail";

const code = (e: unknown) => (e as { code?: string })?.code ?? (e instanceof Error ? e.name : "unknown error");
let ok = true;
try {
  const c = await collections();
  console.log(`Database: connected, ${await c.ipos.countDocuments()} IPOs saved`);
} catch (e) {
  ok = false;
  console.log(`Database: NOT connected (${code(e)}). Check MONGODB_URI, and Network Access in Atlas.`);
} finally {
  await closeDb().catch(() => {});
}
const mail = mailer();
if (!mail) console.log("Email: not set up. Fill in GMAIL_APP_PASSWORD in .env.local. Until then, login codes appear in the terminal.");
else {
  try {
    await mail.transport.verify();
    console.log("Email: signed in, ready to send codes");
  } catch (e) {
    ok = false;
    console.log(code(e) === "EAUTH" ? "Email: Google refused the sign-in. Use a 16-letter app password, not your normal password." : `Email: could not connect (${code(e)}).`);
  }
}
process.exitCode = ok ? 0 : 1;
