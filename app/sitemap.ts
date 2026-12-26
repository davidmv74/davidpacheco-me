import type { MetadataRoute } from "next";

const BASE = "https://davidpacheco.me";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-23");
  return [
    { url: `${BASE}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/projects/credence`, lastModified: new Date("2026-12-26"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/work`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/projects`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/agents`, lastModified, changeFrequency: "monthly", priority: 0.5 },
  ];
}
