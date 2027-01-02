import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Station from "@/components/station/Station";
import { IDEAS } from "@/content/ideas";
import { isOwner, signInReady } from "@/lib/owner";
import SignIn from "./SignIn";

export const metadata: Metadata = {
  title: IDEAS.name,
  description: "A private page.",
  robots: { index: false, follow: false },
};

export default function IdeasPage() {
  return (
    <Suspense fallback={null}>
      <Door />
    </Suspense>
  );
}

/** The board itself carries no cards. It asks for them, and the server checks the sign-in again. */
async function Door() {
  // Checked on a real visit only, never ahead of one: whether a sign-in has run out depends on the time.
  await connection();
  return (await isOwner()) ? <Station name={IDEAS.name} /> : <SignIn name={IDEAS.name} ready={signInReady()} />;
}
