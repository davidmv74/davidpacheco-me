"use client";

import { useState } from "react";

/** Copies a value to the clipboard and says so, for screen readers too. */
export default function CopyButton({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className="min-h-11 shrink-0 rounded-sm border border-accent/40 px-4 font-mono text-xs tracking-wide text-accent-bright transition-colors hover:border-accent hover:bg-accent/10"
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
