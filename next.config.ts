import type { NextConfig } from "next";

// Credence lives on its own origin, https://credence.davidpacheco.me/ (Vercel project
// "credence", built in the credence repo with `node tools/build_all.mjs --profile prod`).
// Its own origin keeps its browser storage and keys apart from this site's.
const CREDENCE = "https://credence.davidpacheco.me";

// Somewhere First has its own subdomain, served by this same Vercel project from the plain
// static pages in public/somewhere-first. The pattern also matches somewherefirst.localhost.
const SOMEWHERE_FIRST = "https://somewherefirst.davidpacheco.me";
const onSomewhereFirst = [{ type: "host" as const, value: "somewherefirst\\..+" }];
const onMainSite = [{ type: "host" as const, value: "davidpacheco\\.me" }];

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
    return {
      // Before the app's own pages, so the subdomain's "/" and "/about" are Somewhere First's.
      beforeFiles: [
        { source: "/", has: onSomewhereFirst, destination: "/somewhere-first/index.html" },
        { source: "/:page([a-z0-9-]+)", has: onSomewhereFirst, destination: "/somewhere-first/:page.html" },
      ],
      // Previews have no subdomain, so the pages stay viewable at /somewhere-first there.
      afterFiles: [
        { source: "/somewhere-first", destination: "/somewhere-first/index.html" },
        { source: "/somewhere-first/:page([a-z0-9-]+)", destination: "/somewhere-first/:page.html" },
      ],
      fallback: [],
    };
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
      { source: "/somewhere-first/why", destination: `${SOMEWHERE_FIRST}/about`, permanent: false },
      // Its pages used to live here. Files (names with a dot) stay put, so shared preview images still load.
      { source: "/somewhere-first", has: onMainSite, destination: `${SOMEWHERE_FIRST}/`, permanent: false },
      { source: "/somewhere-first/:page([a-z0-9-]+)", has: onMainSite, destination: `${SOMEWHERE_FIRST}/:page`, permanent: false },
      // The same old paths on the subdomain itself.
      { source: "/somewhere-first", has: onSomewhereFirst, destination: "/", permanent: false },
      { source: "/somewhere-first/:page([a-z0-9-]+)", has: onSomewhereFirst, destination: "/:page", permanent: false },
      { source: "/labs", destination: "/projects", permanent: true },
    ];
  },
};

export default nextConfig;
