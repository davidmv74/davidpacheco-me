"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * A panel with a soft radial glow that follows the pointer.
 * Sets --mx / --my custom properties consumed by the .glow-panel
 * styles in globals.css. Purely decorative; content is untouched.
 */
export default function GlowPanel({
  as = "div",
  className = "",
  children,
}: {
  as?: "div" | "article";
  className?: string;
  children: ReactNode;
}) {
  const onMouseMove = (event: MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    event.currentTarget.style.setProperty("--mx", `${x}%`);
    event.currentTarget.style.setProperty("--my", `${y}%`);
  };

  const Tag = as;

  return (
    <Tag onMouseMove={onMouseMove} className={`glow-panel ${className}`}>
      {children}
    </Tag>
  );
}
