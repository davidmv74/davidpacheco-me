import type { MetadataRoute } from "next";

const BASE = "https://davidpacheco.me";
const SOMEWHERE_FIRST = "https://somewherefirst.davidpacheco.me";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-23");
  return [
    { url: `${BASE}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/projects/louver`, lastModified: new Date("2026-12-30"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/projects/somewhere-first`, lastModified: new Date("2026-12-26"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SOMEWHERE_FIRST}/`, lastModified: new Date("2026-12-31"), changeFrequency: "weekly", priority: 0.8 },
    { url: `${SOMEWHERE_FIRST}/ai-for-all-korea`, lastModified: new Date("2026-12-31"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SOMEWHERE_FIRST}/starlink-cuba`, lastModified: new Date("2026-12-29"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SOMEWHERE_FIRST}/pix-brazil`, lastModified: new Date("2026-12-26"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SOMEWHERE_FIRST}/about`, lastModified: new Date("2026-12-26"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/work`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/projects`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/agents`, lastModified, changeFrequency: "monthly", priority: 0.5 },
  ];
}
