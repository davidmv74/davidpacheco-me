const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>David Pacheco</title>
    <link>https://davidpacheco.me</link>
    <description>Side projects, hackathon builds and writing by David Pacheco.</description>
    <language>en-us</language>
  </channel>
</rss>
`;

export function GET() {
  return new Response(FEED, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
