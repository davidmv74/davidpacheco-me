import Link from "next/link";
import { KIND_LABEL, formatMonth, type Entry } from "@/content/entries";

/**
 * One line in the site's index: title and premise, then what it is
 * and when. Rows sit on hairlines like a table of contents, not floating cards.
 */
export default function EntryRow({ entry }: { entry: Entry }) {
  const inDevelopment = entry.status === "coming" || !entry.href;
  const meta = [
    KIND_LABEL[entry.kind],
    inDevelopment ? "In development" : entry.date && formatMonth(entry.date),
  ].filter(Boolean);

  const body = (
    <>
      <span className="min-w-0">
        <span className="flex items-baseline gap-2 font-serif text-2xl leading-snug tracking-tight">
          {entry.title}
          {!inDevelopment && (
            <span
              aria-hidden
              className="text-lg text-muted transition-transform duration-200 ease-out group-hover:translate-x-1 group-hover:text-accent"
            >
              →
            </span>
          )}
        </span>
        <span className="mt-1.5 block text-[1.0625rem] leading-relaxed text-foreground/75">
          {entry.line}
        </span>
        <span className="mt-2 block font-mono text-xs text-muted sm:hidden">
          {meta.join(" · ")}
        </span>
      </span>
      <span className="hidden pt-1.5 text-right font-mono text-xs leading-5 text-muted sm:block">
        {meta.map((item) => (
          <span key={item} className="block whitespace-nowrap">
            {item}
          </span>
        ))}
      </span>
    </>
  );

  const row =
    "group -mx-3 grid gap-x-6 rounded-sm px-3 py-6 sm:grid-cols-[1fr_auto] transition-colors duration-200";

  return (
    <li className="border-t border-hairline last:border-b">
      {inDevelopment ? (
        <div className={row}>{body}</div>
      ) : entry.external ? (
        <a href={entry.href} className={`${row} hover:bg-surface-raised/60`}>
          {body}
        </a>
      ) : (
        <Link href={entry.href!} className={`${row} hover:bg-surface-raised/60`}>
          {body}
        </Link>
      )}
    </li>
  );
}

export function EntryIndex({ entries }: { entries: Entry[] }) {
  return (
    <ol>
      {entries.map((entry) => (
        <EntryRow key={entry.title} entry={entry} />
      ))}
    </ol>
  );
}
