import Link from "next/link";
import GlowPanel from "@/components/GlowPanel";
import { KIND_LABEL, formatMonth, type Entry } from "@/content/entries";

const PANEL =
  "rounded-xl border border-white/10 bg-white/[0.03] p-6 shadow-[inset_0_1px_0_rgba(230,237,247,0.05)] transition-colors duration-300 hover:border-accent/50 hover:bg-white/[0.05]";

/** One project, hackathon entry or piece of writing, as a glowing panel. */
export default function EntryCard({ entry }: { entry: Entry }) {
  const coming = entry.status === "coming" || !entry.href;

  const body = (
    <>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tracking-wide text-muted uppercase">
        <span className="text-accent">{KIND_LABEL[entry.kind]}</span>
        {entry.date && <span>{formatMonth(entry.date)}</span>}
        {coming && (
          <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-px text-accent">
            In development
          </span>
        )}
      </span>
      <span className="mt-3 block font-serif text-2xl font-semibold tracking-tight">
        {entry.title}
        {!coming && (
          <>
            {" "}
            <span className="inline-block transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent">
              →
            </span>
          </>
        )}
      </span>
      <span className="mt-2 block leading-relaxed opacity-85">{entry.line}</span>
      {entry.note && (
        <span className="mt-1.5 block text-sm leading-relaxed text-muted">
          {entry.note}
        </span>
      )}
    </>
  );

  return (
    <GlowPanel as="article" className={PANEL}>
      {coming ? (
        <div>{body}</div>
      ) : entry.external ? (
        <a href={entry.href} className="group block">
          {body}
        </a>
      ) : (
        <Link href={entry.href!} className="group block">
          {body}
        </Link>
      )}
    </GlowPanel>
  );
}
