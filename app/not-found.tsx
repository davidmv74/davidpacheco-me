import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl tracking-tight">404</h1>
      <p className="opacity-70">This page doesn&apos;t exist yet.</p>
      <p>
        <Link
          href="/"
          className="underline decoration-accent underline-offset-4 transition-colors hover:text-accent"
        >
          Back home
        </Link>
      </p>
    </div>
  );
}
