import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stories",
  description:
    "Monthly science fiction about the futures we're building. First story coming December 2026.",
  openGraph: {
    title: "Stories — David Pacheco",
    description:
      "Monthly science fiction about the futures we're building. First story coming December 2026.",
    url: "https://davidpacheco.me/stories",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Stories — David Pacheco",
    description:
      "Monthly science fiction about the futures we're building. First story coming December 2026.",
  },
};

export default function StoriesPage() {
  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">Stories</h1>
        <p className="mt-3 text-lg opacity-80">
          Monthly science fiction. First story coming December 2026.
        </p>
      </section>

      <section className="rounded-xl border border-dashed border-black/15 p-6 text-center dark:border-white/20">
        <p className="opacity-60">No stories yet — the archive starts soon.</p>
      </section>
    </div>
  );
}
