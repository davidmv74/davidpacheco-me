/** The main button on a project's page: opens the project itself. */
export default function OpenProject({ href, name }: { href: string; name: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-2 rounded-full bg-accent-bright px-6 py-3 text-lg leading-none font-medium text-background transition-colors hover:bg-foreground"
    >
      Open {name} <span aria-hidden>→</span>
    </a>
  );
}
