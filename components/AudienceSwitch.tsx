"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** People | Agents: the same site for its two audiences. */
export default function AudienceSwitch() {
  const agents = usePathname() === "/agents";
  const base = "rounded-full px-2.5 py-1 transition-colors duration-200";
  return (
    <div
      aria-label="Choose a view of this site"
      className="flex rounded-full border border-hairline p-0.5 font-mono text-[11px]"
    >
      <Link
        href="/"
        aria-current={!agents ? "page" : undefined}
        className={`${base} ${!agents ? "bg-surface-raised text-foreground" : "text-muted hover:text-foreground"}`}
      >
        People
      </Link>
      <Link
        href="/agents"
        aria-current={agents ? "page" : undefined}
        className={`${base} ${agents ? "bg-surface-raised text-accent-bright" : "text-muted hover:text-foreground"}`}
      >
        Agents
      </Link>
    </div>
  );
}
