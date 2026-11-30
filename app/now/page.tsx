import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Now",
  description: "What David Pacheco is focused on now.",
  openGraph: {
    title: "Now — David Pacheco",
    description: "What David Pacheco is focused on now.",
    url: "https://davidpacheco.me/now",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Now — David Pacheco",
    description: "What David Pacheco is focused on now.",
  },
};

export default function NowPage() {
  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">Now</h1>
        <p className="mt-3 text-sm opacity-60">
          Last updated: November 29, 2026.
        </p>
      </section>

      <p className="opacity-60">Coming soon.</p>
    </div>
  );
}
