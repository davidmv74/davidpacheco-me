import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import { IBM_Plex_Mono, Newsreader } from "next/font/google";
import Link from "next/link";
import { ViewTransition } from "react";
import AudienceSwitch from "@/components/AudienceSwitch";
import NavStars from "@/components/NavStars";
import SkyBackdrop from "@/components/SkyBackdrop";
import "./globals.css";

// One serif for both display and reading, one mono for metadata: an editorial
// notebook rather than the default app-template pairing.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://davidpacheco.me"),
  title: {
    default: "David Pacheco",
    template: "%s — David Pacheco",
  },
  description:
    "David Pacheco — Senior Product Manager. By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.",
  openGraph: {
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.",
    url: "https://davidpacheco.me",
    siteName: "David Pacheco",
    type: "website",
  },
  alternates: {
    types: {
      "application/rss+xml": [{ url: "/rss.xml", title: "David Pacheco" }],
    },
  },
  twitter: {
    card: "summary_large_image",
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SkyBackdrop />
        <script
          type="application/ld+json"
          // Who this site is about, for search engines and agents.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Person",
              name: "David Pacheco",
              url: "https://davidpacheco.me",
              jobTitle: "Senior Product Manager",
              worksFor: { "@type": "Organization", name: "Cadence" },
              alumniOf: { "@type": "CollegeOrUniversity", name: "MIT" },
              homeLocation: {
                "@type": "Place",
                name: "Cambridge, Massachusetts",
              },
              sameAs: ["https://www.linkedin.com/in/david-pacheco"],
            }),
          }}
        />
        <header className="relative z-10 border-b border-hairline bg-background/35 backdrop-blur-[2px]">
          <div className="flex w-full flex-wrap items-center justify-between gap-x-6 px-5 pt-3 sm:px-8 sm:py-2">
            <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-start">
              <Link
                href="/"
                className="py-2 font-serif text-xl whitespace-nowrap tracking-tight transition-colors hover:text-accent"
              >
                David Pacheco
              </Link>
              <AudienceSwitch />
            </div>
            <NavStars />
          </div>
        </header>

        <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12">
          {/* The sky stays put between pages; only the page itself crossfades. */}
          <ViewTransition default="page-fade">{children}</ViewTransition>
        </main>

        <footer className="border-t border-hairline">
          <div className="mx-auto flex w-full max-w-2xl flex-wrap gap-x-5 gap-y-2 px-5 py-5 font-mono text-xs tracking-wide text-muted">
            <a
              href="mailto:davidmv74@gmail.com"
              className="transition-colors hover:text-accent"
            >
              davidmv74@gmail.com
            </a>
            <a
              href="https://www.linkedin.com/in/david-pacheco"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-accent"
            >
              LinkedIn
            </a>
            <Link href="/feed" className="transition-colors hover:text-accent">
              Follow (RSS)
            </Link>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
