import nodemailer from "nodemailer";
import { collections } from "./db";
import type { MailStatus } from "./types";

/** Gmail needs only an address and an app password. SMTP_URL works for any other service. */
export function mailer() {
  const { GMAIL_USER: user, SMTP_URL: url, EMAIL_FROM: from } = process.env;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ""); // Google shows it with spaces
  const timeouts = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 };
  if (user && pass) {
    return { from: `IPO Lens <${user}>`, transport: nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass }, ...timeouts }) };
  }
  return url ? { from, transport: nodemailer.createTransport({ url, ...timeouts }) } : null;
}

function reason(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === "EAUTH") return "The email account refused the sign-in. Create a new app password.";
  if (code === "EENVELOPE") return "The email service refused the address, or a sending limit was reached.";
  if (["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EDNS"].includes(code ?? "")) return "Could not reach the email service.";
  return `The email service reported an error (${code ?? "unknown"}).`;
}

/** Keeps the result for the Admin page. A database problem here must not stop a login. */
async function record(error: string | null) {
  const now = new Date();
  try {
    await (await collections()).mail.updateOne({ _id: "login" }, error
      ? { $set: { lastFailedAt: now, lastError: error }, $inc: { failures: 1 } }
      : { $set: { lastSentAt: now, lastError: null, failures: 0 } }, { upsert: true });
  } catch {
    console.error("[mail] could not save the email status");
  }
}

/** The login library hides sending errors from visitors, so they are logged and recorded here. */
export async function sendMail(message: { to: string; subject: string; text: string }, mail: Pick<NonNullable<ReturnType<typeof mailer>>, "from"> & { transport: { sendMail(m: object): Promise<unknown> } }) {
  try {
    await mail.transport.sendMail({ from: mail.from, ...message });
  } catch (e) {
    const error = reason(e);
    console.error(`[mail] login code not sent: ${error}`);
    await record(error);
    throw new Error("Login email failed"); // the original error can contain the address
  }
  await record(null);
}

export const getMailStatus = async (): Promise<MailStatus | null> => (await collections()).mail.findOne({ _id: "login" });
