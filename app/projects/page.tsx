import type { Metadata } from "next";
import { EntryIndex } from "@/components/EntryRow";
import { ENTRIES, entriesOf } from "@/content/entries";

const DESCRIPTION =
  "Side projects and hackathon builds: working prototypes, live and unfinished.";

export const metadata: Metadata = {
  title: "Projects",
  description: DESCRIPTION,
  openGraph: {
    title: "Projects — David Pacheco",
    description: DESCRIPTION,
    url: "https://davidpacheco.me/projects",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Projects — David Pacheco",
    description: DESCRIPTION,
  },
};

export default function ProjectsPage() {
  const projects = entriesOf("project", "hackathon");
  return (
    <div className="space-y-12">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Projects</h1>
        <p className="mt-4 font-serif text-xl leading-relaxed opacity-85">
          Things I build on the side and at hackathons. Working prototypes,
          live and unfinished.
        </p>
      </section>

      <section>
        <EntryIndex entries={projects} total={ENTRIES} />
      </section>
    </div>
  );
}
