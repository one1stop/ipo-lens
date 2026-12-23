import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { ConfigError, rawDb } from "./db";
import { mailer, sendMail } from "./mail";

/** Login stays off until a secret is set. */
export const authEnabled = () => Boolean(process.env.BETTER_AUTH_SECRET);

const isProd = () => process.env.NODE_ENV === "production" && process.env.LOCAL_TEST_MODE !== "1";

/** "*" lets anyone in. An empty list lets nobody in online, so a missing setting never opens the app. */
export function isAllowed(email: string): boolean {
  const list = (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.length ? list.includes("*") || list.includes(email.trim().toLowerCase()) : !isProd();
}

async function sendCode({ email, otp }: { email: string; otp: string }) {
  // Say nothing to the visitor, so nobody can find out which emails are allowed.
  if (!isAllowed(email)) return console.warn("[auth] login code not sent: email is not in ALLOWED_EMAILS");
  const mail = mailer();
  if (!mail) {
    if (isProd()) throw new ConfigError("Email is not set up. See .env.example.");
    return console.log(`\n[auth] Login code (development only): ${otp}\n`);
  }
  await sendMail({
    to: email,
    subject: `${otp} is your IPO Lens login code`,
    text: `Your login code is ${otp}. It expires in 5 minutes. If you did not ask for it, ignore this email.`,
  }, mail);
}

function create() {
  if (!process.env.BETTER_AUTH_SECRET) throw new ConfigError("BETTER_AUTH_SECRET is not set. See .env.example.");
  return betterAuth({
    appName: "IPO Lens",
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    database: mongodbAdapter(rawDb()),
    rateLimit: { enabled: true, storage: "database" },
    telemetry: { enabled: false },
    plugins: [emailOTP({ otpLength: 6, expiresIn: 300, allowedAttempts: 3, storeOTP: "hashed", sendVerificationOTP: sendCode })],
  });
}

let instance: ReturnType<typeof create> | undefined;
/** Created on first use, so the app can be built without secrets. */
export const getAuth = () => (instance ??= create());

export async function getUser() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  // Removing someone from ALLOWED_EMAILS also ends their access.
  return session && isAllowed(session.user.email) ? session.user : null;
}
