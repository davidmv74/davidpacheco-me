"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { IDEAS } from "@/content/ideas";

const NAV = [
  { href: "/work", label: "Work" },
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "About" },
];

// Set when David signs in on this device (lib/owner.ts). Visitors never see this tab.
const signedInHere = () => document.cookie.split("; ").includes("ideas-tab=1");
const never = () => () => {};

/**
 * The menu as a small constellation: each page is a star on a faint line,
 * and the page you are on is the one that's lit.
 */
export default function NavStars() {
  const path = usePathname();
  const mine = useSyncExternalStore(never, signedInHere, () => false);
  const nav = mine ? [...NAV, { href: IDEAS.href, label: IDEAS.name }] : NAV;
  return (
    <nav
      aria-label="Pages"
      className="relative -mx-2 flex w-full justify-between font-mono text-[13px] sm:w-auto sm:justify-end sm:gap-1"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-[13px] right-4 left-4 h-px bg-gradient-to-r from-transparent via-hairline to-transparent"
      />
      {nav.map((item) => {
        const here = path === item.href || path.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={here ? "page" : undefined}
            className={`group relative flex flex-col items-center gap-1.5 px-2.5 pt-2 pb-2.5 transition-colors duration-200 ${
              here ? "text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            <span
              aria-hidden
              className={`relative block rounded-full transition-all duration-300 ${
                here
                  ? "h-[7px] w-[7px] bg-accent-bright shadow-[0_0_10px_3px_rgba(103,232,249,0.55)]"
                  : "h-[4px] w-[4px] bg-foreground/45 group-hover:bg-foreground/90 group-hover:shadow-[0_0_8px_2px_rgba(230,237,247,0.35)]"
              }`}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
