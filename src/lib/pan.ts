import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { ConfigError } from "./db";

/** Three letters, a holder type, a letter, four digits, a letter. */
const PAN = /^[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]$/;
export const normalisePan = (input: string): string | null => {
  const pan = input.replace(/\s/g, "").toUpperCase();
  return PAN.test(pan) ? pan : null;
};
export const maskPan = (pan: string) => `${pan.slice(0, 3)}xxxxx${pan.slice(-2)}`;

function key(use: "encrypt" | "lookup"): Buffer {
  const master = Buffer.from(process.env.PAN_KEY ?? "", "base64");
  if (master.length !== 32) throw new ConfigError("PAN_KEY is missing or is not 32 bytes. See .env.example.");
  return Buffer.from(hkdfSync("sha256", master, "", `ipo-lens:pan:${use}:v1`, 32));
}

/** Lets us spot a duplicate PAN without decrypting anything. */
export const panHash = (userId: string, pan: string) => createHmac("sha256", key("lookup")).update(`${userId}:${pan}`).digest("hex");

/** `owner` is authenticated too, so a record copied to another user cannot be read. */
export function encryptPan(pan: string, owner: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("encrypt"), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(pan, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptPan(stored: string, owner: string): string {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Unknown PAN format");
  const d = createDecipheriv("aes-256-gcm", key("encrypt"), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAAD(Buffer.from(owner)).setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}
