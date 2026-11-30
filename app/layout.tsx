import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://davidpacheco.me"),
  title: {
    default: "David Pacheco",
    template: "%s — David Pacheco",
  },
  description:
    "David Pacheco — Senior Product Manager. I build healthcare products at scale and write short sci-fi to think harder about where the technology I ship is actually going.",
  openGraph: {
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.",
    url: "https://davidpacheco.me",
    siteName: "David Pacheco",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.",
  },
};

const NAV = [
  { href: "/work", label: "Work" },
  { href: "/stories", label: "Stories" },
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b border-black/10 dark:border-white/15">
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-4">
            <Link href="/" className="font-semibold tracking-tight">
              David Pacheco
            </Link>
            <nav className="flex gap-4 text-sm">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="opacity-70 transition-opacity hover:opacity-100"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">
          {children}
        </main>

        <footer className="border-t border-black/10 dark:border-white/15">
          <div className="mx-auto flex w-full max-w-2xl flex-wrap gap-x-5 gap-y-2 px-5 py-5 text-sm opacity-80">
            <a href="mailto:davidmv74@gmail.com" className="hover:underline">
              davidmv74@gmail.com
            </a>
            <a
              href="https://www.linkedin.com/in/david-pacheco"
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              LinkedIn
            </a>
            <a href="/rss.xml" className="hover:underline">
              RSS
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
