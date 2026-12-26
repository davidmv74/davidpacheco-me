import type { NextConfig } from "next";

// Credence lives on its own origin, https://credence.davidpacheco.me/ (Vercel project
// "credence", built in the credence repo with `node tools/build_all.mjs --profile prod`).
// Its own origin keeps its browser storage and keys apart from this site's.
const CREDENCE = "https://credence.davidpacheco.me";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Somewhere First is a set of plain static pages in public/somewhere-first, with its own look.
      { source: "/somewhere-first", destination: "/somewhere-first/index.html" },
      { source: "/somewhere-first/:page([a-z0-9-]+)", destination: "/somewhere-first/:page.html" },
    ];
  },
  async redirects() {
    return [
      // Old links (the demo shops and early shares) used /labs/credence/.
      { source: "/labs/credence", destination: `${CREDENCE}/`, permanent: false },
      { source: "/labs/credence/index.html", destination: `${CREDENCE}/`, permanent: false },
      { source: "/labs/credence/:path*", destination: `${CREDENCE}/:path*`, permanent: false },
      // The site's sections were renamed: Stories became Writing, Labs became Projects.
      // No Writing section until the first piece is published; both send people home for now.
      { source: "/stories", destination: "/", permanent: false },
      { source: "/writing", destination: "/", permanent: false },
      // The Now page was removed.
      { source: "/now", destination: "/about", permanent: false },
      // Somewhere First: "Why we make this" became About.
      { source: "/somewhere-first/why", destination: "/somewhere-first/about", permanent: false },
      { source: "/labs", destination: "/projects", permanent: true },
    ];
  },
};

export default nextConfig;
