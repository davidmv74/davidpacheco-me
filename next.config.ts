import type { NextConfig } from "next";

// Credence is a static agentic website copied verbatim into public/labs/credence/
// (built in the credence repo with `node tools/build_all.mjs --profile prod`).
const CREDENCE = "/labs/credence";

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
  async redirects() {
    // Next serves public/ files only by their exact path, and strips trailing slashes, so
    // /labs/credence/ arrives here as /labs/credence. Send it to the page itself, so the
    // page's relative asset paths resolve under /labs/credence/.
    return [
      { source: CREDENCE, destination: `${CREDENCE}/index.html`, permanent: false },
      // The site's sections were renamed: Stories became Writing, Labs became Projects.
      // No Writing section until the first piece is published; both send people home for now.
      { source: "/stories", destination: "/", permanent: false },
      { source: "/writing", destination: "/", permanent: false },
      { source: "/labs", destination: "/projects", permanent: true },
    ];
  },
  async headers() {
    // Other agentic websites read these files cross-origin (agent network, manifest,
    // discovery files, and the action bridge they open).
    const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    return [
      "/agent-manifest.json",
      "/credence.network.json",
      "/links.json",
      "/agent-mcp.json",
      "/.well-known/:path*",
      "/bridge/:path*",
      "/runtime/:path*",
      "/docs/:path*",
    ].map((path) => ({ source: `${CREDENCE}${path}`, headers: cors }));
  },
};

export default nextConfig;
