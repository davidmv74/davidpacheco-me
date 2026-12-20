import type { Metadata } from "next";

import PageHeader, { DimStar } from "@/components/PageHeader";

const NOW = [
  "Building remote care products at Cadence.",
  "Shipping Credence, my entry to the Open Agentic Web Challenge, and the first of the side projects I am building in public.",
  "Living in Cambridge, Massachusetts.",
];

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
    <div className="space-y-10">
      <PageHeader eyebrow="Updated December 20, 2026" title="Now" />
      <ul className="space-y-4 leading-relaxed">
        {NOW.map((line) => (
          <li key={line} className="flex items-start gap-3">
            <span className="mt-[0.4em]">
              <DimStar />
            </span>
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
