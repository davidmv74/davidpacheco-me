"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import DeepSky from "@/components/DeepSky";

/**
 * One sky behind every page, so moving around the site feels like moving
 * within the same space. It is full strength on the home page, where the
 * map lives, and dimmed on reading pages so text stays easy to read. It
 * drifts a little as you scroll, for depth.
 */
export default function SkyBackdrop() {
  const home = usePathname() === "/";
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        ref.current?.style.setProperty(
          "--drift",
          `${Math.min(window.scrollY, 2000) * -0.06}px`,
        );
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        ref={ref}
        className="absolute -inset-y-24 inset-x-0 transition-opacity duration-700 ease-out"
        style={{
          opacity: home ? 1 : 0.5,
          transform: "translate3d(0, var(--drift, 0px), 0)",
        }}
      >
        <DeepSky />
      </div>
      {/* On reading pages, a soft shade behind the text column. */}
      <div
        className="absolute inset-0 transition-opacity duration-700 ease-out"
        style={{
          opacity: home ? 0 : 1,
          background:
            "radial-gradient(ellipse 42rem 120% at 50% 30%, rgba(5, 7, 13, 0.72), rgba(5, 7, 13, 0.2) 70%, transparent)",
        }}
      />
    </div>
  );
}
