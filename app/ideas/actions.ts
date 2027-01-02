"use server";

import { redirect } from "next/navigation";
import { IDEAS } from "@/content/ideas";
import { signInWith, signOutHere } from "@/lib/owner";

const PROBLEM = {
  wrong: "That isn’t the password.",
  wait: "Too many tries. Wait 15 minutes, then try again.",
  "not-ready": "Sign-in isn’t set up yet.",
};

export async function signIn(_: string, form: FormData): Promise<string> {
  let result;
  try {
    result = await signInWith(String(form.get("password") ?? ""));
  } catch (error) {
    console.error("Sign-in failed:", (error as { code?: string }).code ?? (error as Error).name);
    return "The database didn’t answer. Try again in a moment.";
  }
  if (result !== "ok") return PROBLEM[result];
  redirect(IDEAS.href);
}

export async function signOut() {
  await signOutHere();
  redirect("/");
}
