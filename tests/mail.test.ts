import { afterEach, expect, it, vi } from "vitest";
import { mailer } from "@/lib/mail";

afterEach(() => vi.unstubAllEnvs());
const env = (user: string, pass: string, url = "") => { vi.stubEnv("GMAIL_USER", user); vi.stubEnv("GMAIL_APP_PASSWORD", pass); vi.stubEnv("SMTP_URL", url); };

it("uses Gmail once the app password is set, ignoring its spaces", () => {
  env("sender@example.com", "abcd efgh ijkl mnop");
  const mail = mailer()!;
  expect(mail.from).toBe("IPO Lens <sender@example.com>");
  expect(mail.transport.options).toMatchObject({ host: "smtp.gmail.com", secure: true, auth: { user: "sender@example.com", pass: "abcdefghijklmnop" } });
});

it("falls back to SMTP_URL, or to nothing", () => {
  env("sender@example.com", "");
  expect(mailer()).toBeNull();
  env("", "", "smtps://u:p@smtp.example.com:465");
  expect(mailer()).not.toBeNull();
});
