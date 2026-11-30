import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description:
    "0→1 building, scaled in regulated, high-stakes healthcare. Experience, selected work, and writing on product — coming soon.",
  openGraph: {
    title: "Work — David Pacheco",
    description:
      "0→1 building, scaled in regulated, high-stakes healthcare.",
    url: "https://davidpacheco.me/work",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Work — David Pacheco",
    description:
      "0→1 building, scaled in regulated, high-stakes healthcare.",
  },
};

const SECTIONS = ["Experience", "Selected work", "Writing on product"];

export default function WorkPage() {
  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">Work</h1>
        <p className="mt-3 text-lg opacity-80">
          0→1 building, scaled in regulated, high-stakes healthcare.
        </p>
      </section>

      {SECTIONS.map((section) => (
        <section key={section}>
          <h2 className="text-xl font-semibold tracking-tight">{section}</h2>
          <p className="mt-2 opacity-60">Coming soon.</p>
        </section>
      ))}
    </div>
  );
}
