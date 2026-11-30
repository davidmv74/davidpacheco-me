"use client";

import Link from "next/link";
import type { MouseEvent } from "react";

/**
 * A home-page door card: a panel floating in the field, with a soft
 * radial glow that follows the pointer and a brightening hairline.
 */
export default function DoorCard({
  href,
  title,
  line,
}: {
  href: string;
  title: string;
  line: string;
}) {
  const onMouseMove = (event: MouseEvent<HTMLAnchorElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    event.currentTarget.style.setProperty("--mx", `${x}%`);
    event.currentTarget.style.setProperty("--my", `${y}%`);
  };

  return (
    <Link
      href={href}
      onMouseMove={onMouseMove}
      className="glow-panel group rounded-xl border border-white/10 bg-white/[0.03] p-6 shadow-[inset_0_1px_0_rgba(230,237,247,0.05)] transition-colors duration-300 hover:border-accent/50 hover:bg-white/[0.05]"
    >
      <span className="font-serif text-xl font-semibold">
        {title}{" "}
        <span className="inline-block transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent">
          →
        </span>
      </span>
      <span className="mt-1.5 block text-sm leading-relaxed text-muted">
        {line}
      </span>
    </Link>
  );
}
