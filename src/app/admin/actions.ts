"use server";
import { revalidatePath } from "next/cache";
import * as admin from "@/lib/admin";
import { authEnabled, getUser } from "@/lib/auth";

async function asAdmin(job: (email: string) => Promise<string | null>): Promise<string | null> {
  try {
    const user = authEnabled() ? await getUser() : null;
    if (!user || !admin.isAdmin(user.email)) return "Only an admin can do that.";
    const problem = await job(user.email);
    revalidatePath("/admin");
    return problem;
  } catch (e) {
    console.error("[admin]", e instanceof Error ? e.name : "error");
    return "Something went wrong on our side. Try again.";
  }
}
export const refreshSource = async (id: string) => asAdmin(async (by) => (id === "investorgain" || id === "chittorgarh" ? admin.refreshSource(by, id) : "Unknown source."));
export const correctGmp = async (ipoId: string, value: string) => asAdmin((by) => admin.correctGmp(by, String(ipoId), String(value)));
export const clearCorrection = async (ipoId: string) => asAdmin((by) => admin.clearCorrection(by, String(ipoId)));
