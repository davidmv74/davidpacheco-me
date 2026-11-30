import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight">404</h1>
      <p className="opacity-70">This page doesn&apos;t exist yet.</p>
      <p>
        <Link href="/" className="underline underline-offset-2">
          Back home
        </Link>
      </p>
    </div>
  );
}
