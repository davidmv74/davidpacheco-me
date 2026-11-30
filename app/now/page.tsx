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
    card: "summary_large_image",
    title: "Now — David Pacheco",
    description: "What David Pacheco is focused on now.",
  },
};

export default function NowPage() {
  return (
    <div className="space-y-8">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Now</h1>
        <p className="mt-3 text-sm opacity-60">
          Last updated: November 29, 2026.
        </p>
      </section>

      <div className="space-y-4 leading-relaxed">
        <p>Building remote care products at Cadence.</p>
        <p>Writing the first story for this site, for December.</p>
        <p>Living in Cambridge, Massachusetts.</p>
      </div>
    </div>
  );
}
