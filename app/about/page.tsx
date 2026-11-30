import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About",
  description:
    "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
  openGraph: {
    title: "About — David Pacheco",
    description:
      "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
    url: "https://davidpacheco.me/about",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "About — David Pacheco",
    description:
      "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
  },
};

export default function AboutPage() {
  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">About</h1>
        <p className="mt-3 text-lg opacity-80">
          David Pacheco. Senior Product Manager. Previously software
          engineering and a startup.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">
          What I&apos;m curious about
        </h2>
        <p className="mt-2 opacity-60">Coming soon.</p>
      </section>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">Contact</h2>
        <p className="mt-2 opacity-80">
          Email:{" "}
          <a
            href="mailto:davidmv74@gmail.com"
            className="underline underline-offset-2"
          >
            davidmv74@gmail.com
          </a>
          <br />
          LinkedIn:{" "}
          <a
            href="https://www.linkedin.com/in/david-pacheco"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            linkedin.com/in/david-pacheco
          </a>
        </p>
      </section>
    </div>
  );
}
