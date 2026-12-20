import type { Metadata } from "next";
import { agentText } from "@/content/profile";

const DESCRIPTION = "This site, as an AI agent reads it.";

export const metadata: Metadata = {
  title: "For agents",
  description: DESCRIPTION,
  openGraph: {
    title: "For agents — David Pacheco",
    description: DESCRIPTION,
    url: "https://davidpacheco.me/agents",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "For agents — David Pacheco",
    description: DESCRIPTION,
  },
};

export default function AgentsPage() {
  const text = agentText();
  return (
    <div className="space-y-10">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">For agents</h1>
        <p className="mt-4 font-serif text-xl leading-relaxed text-foreground/85">
          I think the web is about to have two audiences: people, and the agents
          people send on their behalf. This is the same site, written for the
          second one.
        </p>
        <p className="mt-3 text-muted">
          An agent can fetch it at{" "}
          <a
            href="/llms.txt"
            className="font-mono text-[0.95rem] text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
          >
            /llms.txt
          </a>
          .
        </p>
      </section>

      <section
        aria-label="The agent-readable text of this site"
        className="relative left-1/2 w-[min(48rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-md border border-hairline bg-surface-raised/50"
      >
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2 font-mono text-xs text-muted">
          <span>GET /llms.txt</span>
          <span>text/plain · {text.length.toLocaleString("en-US")} bytes</span>
        </div>
        <pre className="overflow-x-auto px-4 py-5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-foreground/90">
          {text}
        </pre>
      </section>
    </div>
  );
}
