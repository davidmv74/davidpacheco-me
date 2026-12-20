import type { Metadata } from "next";
import { IBM_Plex_Mono, Newsreader } from "next/font/google";
import Link from "next/link";
import AudienceSwitch from "@/components/AudienceSwitch";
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
  twitter: {
    card: "summary_large_image",
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.",
  },
};

const NAV = [
  { href: "/work", label: "Work" },
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "About" },
  { href: "/now", label: "Now" },
];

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
              homeLocation: { "@type": "Place", name: "Cambridge, Massachusetts" },
              sameAs: ["https://www.linkedin.com/in/david-pacheco"],
            }),
          }}
        />
        <header className="border-b border-hairline">
          <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-x-6 px-5 pt-3 sm:py-2">
            <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-start">
              <Link
                href="/"
                className="py-2 font-serif text-xl whitespace-nowrap tracking-tight transition-colors hover:text-accent"
              >
                David Pacheco
              </Link>
              <AudienceSwitch />
            </div>
            <nav className="-mx-2 flex w-full justify-between font-mono text-[13px] sm:w-auto sm:justify-end">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="px-2 py-3 text-muted transition-colors duration-200 hover:text-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12">
          {children}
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
            <a
              href="/rss.xml"
              className="transition-colors hover:text-accent"
            >
              RSS
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
