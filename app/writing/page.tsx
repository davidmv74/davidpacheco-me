import type { Metadata } from "next";
import { EntryIndex } from "@/components/EntryRow";
import { ENTRIES, entriesOf } from "@/content/entries";

const DESCRIPTION =
  "Short fiction and essays about the futures we're building, and what building them teaches.";

export const metadata: Metadata = {
  title: "Writing",
  description: DESCRIPTION,
  openGraph: {
    title: "Writing — David Pacheco",
    description: DESCRIPTION,
    url: "https://davidpacheco.me/writing",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Writing — David Pacheco",
    description: DESCRIPTION,
  },
};

export default function WritingPage() {
  const pieces = entriesOf("writing");
  return (
    <div className="space-y-12">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Writing</h1>
        <p className="mt-4 font-serif text-xl leading-relaxed opacity-85">
          Short fiction and essays about where the technology I work on is
          actually going.
        </p>
      </section>

      <section>
        <EntryIndex entries={pieces} total={ENTRIES} />
      </section>
    </div>
  );
}
