import type { MetadataRoute } from "next";

const BASE = "https://davidpacheco.me";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-11-29");
  return [
    { url: `${BASE}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/work`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/stories`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/labs`, lastModified: new Date("2026-12-20"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/now`, lastModified, changeFrequency: "monthly", priority: 0.6 },
  ];
}
