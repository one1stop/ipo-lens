"use server";
import { revalidatePath } from "next/cache";
import * as accounts from "@/lib/accounts";
import { authEnabled, getUser } from "@/lib/auth";

const SIGN_IN = "You've been signed out. Sign in and try again.";

/** Runs a job for the signed-in user. Errors never include what was typed. */
async function asUser(job: (userId: string) => Promise<string | null | void>): Promise<string | null> {
  try {
    const user = authEnabled() ? await getUser() : null;
    if (!user) return SIGN_IN;
    const problem = (await job(user.id)) ?? null;
    if (!problem) {
      revalidatePath("/account");
      revalidatePath("/allotment");
    }
    return problem;
  } catch (e) {
    console.error("[accounts]", e instanceof Error ? e.name : "error");
    return "Something went wrong on our side. Nothing was changed. Try again.";
  }
}

export const addPan = async (nickname: string, pan: string, consent: boolean) =>
  asUser((id) => accounts.addPan(id, { nickname: String(nickname), pan: String(pan), consent: consent === true }));
export const deletePan = async (panId: string) => asUser((id) => accounts.deletePan(id, String(panId)));
export const deleteAll = async () => asUser((id) => accounts.deleteAll(id));
export const saveApplication = async (input: accounts.ApplicationInput) => asUser((id) => accounts.saveApplication(id, input));
export const deleteApplication = async (panId: string, ipoId: string) => asUser((id) => accounts.deleteApplication(id, String(panId), String(ipoId)));

/** Returns the full PAN to its owner, for pasting into the registrar's page. */
export async function revealPan(panId: string): Promise<string | null> {
  try {
    const user = authEnabled() ? await getUser() : null;
    return user && (await accounts.revealPan(user.id, String(panId)));
  } catch {
    return null;
  }
}
