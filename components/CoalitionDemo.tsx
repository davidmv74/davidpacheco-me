"use client";

import { useMemo, useState } from "react";

const AGENTS = ["Tess", "Marco", "Iris", "Kenji", "Ada"];

/**
 * Placeholder interactive demo: five agents each lean toward a proposal.
 * Move the sliders and the weighted-majority outcome recomputes live.
 */
export default function CoalitionDemo() {
  const [support, setSupport] = useState<number[]>([80, 65, 45, 30, 55]);

  const average = useMemo(
    () => support.reduce((sum, v) => sum + v, 0) / support.length,
    [support],
  );
  const passes = average >= 50;

  return (
    <section className="rounded-xl border border-black/10 p-5 dark:border-white/15">
      <h2 className="text-sm font-semibold tracking-wide uppercase opacity-60">
        Interactive demo — placeholder
      </h2>
      <p className="mt-2 text-sm opacity-80">
        Five agents vote on a proposal. Set how strongly each one supports it
        and watch the coalition outcome change.
      </p>

      <div className="mt-4 space-y-3">
        {AGENTS.map((name, i) => (
          <label key={name} className="flex items-center gap-3 text-sm">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor: `hsl(${support[i] * 1.2}, 70%, 45%)`,
              }}
            />
            <span className="w-12 shrink-0">{name}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={support[i]}
              onChange={(e) => {
                const next = [...support];
                next[i] = Number(e.target.value);
                setSupport(next);
              }}
              className="flex-1"
              aria-label={`${name} support`}
            />
            <span className="w-10 shrink-0 text-right tabular-nums">
              {support[i]}%
            </span>
          </label>
        ))}
      </div>

      <p className="mt-4 text-sm font-medium" aria-live="polite">
        Average support {average.toFixed(0)}% — the proposal{" "}
        {passes ? "passes" : "fails"}.
      </p>
    </section>
  );
}
