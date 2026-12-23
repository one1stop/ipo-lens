import { randomBytes } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import * as accounts from "@/lib/accounts";
import { closeDb, collections } from "@/lib/db";
import { DEMO_ID, seedDemo } from "@/lib/demo";
import { decryptPan, encryptPan, maskPan, normalisePan } from "@/lib/pan";
import { statusPage } from "@/lib/registrars";

// Made-up PANs.
const A = "ABCPE1234F", B = "ZZZPZ9999Z";
let mongo: MongoMemoryServer;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  Object.assign(process.env, { MONGODB_URI: mongo.getUri(), MONGODB_DB: "accounts_test", PAN_KEY: randomBytes(32).toString("base64") });
}, 90_000);
afterAll(async () => { await closeDb(); await mongo?.stop(); });
beforeEach(async () => {
  const c = await collections();
  await Promise.all([c.pans.deleteMany({}), c.applications.deleteMany({})]);
  await seedDemo();
});
const add = (user: string, pan: string, nickname = "Me") => accounts.addPan(user, { nickname, pan, consent: true });

it("validates and masks PANs", () => {
  expect(normalisePan(" abcpe 1234f ")).toBe(A);
  for (const bad of ["ABCXE1234F", "ABCPE12345", "ABCPE1234", "", "ABCPE1234FF"]) expect(normalisePan(bad)).toBeNull();
  expect(maskPan(A)).toBe("ABCxxxxx4F");
});

it("encrypts differently each time and rejects tampering, another owner or another key", () => {
  const one = encryptPan(A, "u1");
  expect(one).not.toBe(encryptPan(A, "u1"));
  expect(decryptPan(one, "u1")).toBe(A);
  expect(() => decryptPan(one, "u2")).toThrow();
  const parts = one.split(".");
  parts[3] = Buffer.from("XXXXXXXXXX").toString("base64url");
  expect(() => decryptPan(parts.join("."), "u1")).toThrow();
  const old = process.env.PAN_KEY;
  process.env.PAN_KEY = randomBytes(32).toString("base64");
  expect(() => decryptPan(one, "u1")).toThrow();
  process.env.PAN_KEY = "short";
  expect(() => encryptPan(A, "u1")).toThrow(/PAN_KEY/);
  process.env.PAN_KEY = old;
});

it("stores no readable PAN, and refuses duplicates or missing consent", async () => {
  expect(await add("u1", A)).toBeNull();
  expect(await add("u1", A.toLowerCase())).toMatch(/already/);
  expect(await add("u2", A)).toBeNull();
  expect(await accounts.addPan("u1", { nickname: "x", pan: B, consent: false })).toMatch(/permission/);
  const raw = JSON.stringify(await (await collections()).pans.find().toArray());
  expect(raw).not.toContain(A);
  expect(raw).not.toContain("ABCxxxxx");
  expect(await accounts.listPans("u1")).toMatchObject([{ nickname: "Me", masked: "ABCxxxxx4F" }]);
});

it("keeps users apart", async () => {
  await add("u1", A);
  const id = (await accounts.listPans("u1"))[0]!.id;
  const app = { panId: id, ipoId: DEMO_ID, category: "Retail" as const, shares: 75, status: "allotted" as const, sharesAllotted: 75 };
  expect(await accounts.revealPan("u2", id)).toBeNull();
  expect(await accounts.saveApplication("u2", app)).toMatch(/couldn't find/);
  expect(await accounts.saveApplication("u1", app)).toBeNull();
  await accounts.deletePan("u2", id);
  await accounts.deleteApplication("u2", id, DEMO_ID);
  await accounts.deleteAll("u2");
  expect(await accounts.revealPan("u1", id)).toBe(A);
  expect(await accounts.listApplications("u1")).toHaveLength(1);
  expect(await accounts.listApplications("u2")).toHaveLength(0);
});

it("keeps one application per PAN and IPO, checks shares, and deletes with the PAN", async () => {
  await add("u1", A);
  const id = (await accounts.listPans("u1"))[0]!.id;
  const app = { panId: id, ipoId: DEMO_ID, category: "Retail" as const, shares: 75, status: "waiting" as const, sharesAllotted: 50 };
  await accounts.saveApplication("u1", app);
  expect(await accounts.listApplications("u1")).toMatchObject([{ status: "waiting", sharesAllotted: 0, ipoName: "Demo Industries" }]);
  expect(await accounts.saveApplication("u1", { ...app, status: "allotted", sharesAllotted: 76 })).toMatch(/allotted/);
  expect(await accounts.saveApplication("u1", { ...app, shares: 1.5 })).toMatch(/whole number/);
  await accounts.saveApplication("u1", { ...app, status: "allotted", sharesAllotted: 75 });
  expect(await accounts.listApplications("u1")).toMatchObject([{ status: "allotted", sharesAllotted: 75 }]);
  await accounts.deletePan("u1", id);
  expect(await accounts.listApplications("u1")).toEqual([]);
});

it("works out the success rate from known results only", () => {
  const s = (...status: ("waiting" | "allotted" | "not_allotted")[]) => accounts.successRate(status.map((x) => ({ status: x })));
  expect(s("waiting")).toBeNull();
  expect(s("waiting", "allotted", "not_allotted", "not_allotted")).toEqual({ won: 1, decided: 3 });
});

it("links only to confirmed registrar pages", () => {
  expect(statusPage("KFin Technologies Ltd.")?.url).toBe("https://ipostatus.kfintech.com/");
  expect([statusPage("Skyline Financial Services"), statusPage(null)]).toEqual([null, null]);
});
