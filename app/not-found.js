import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md border border-[var(--rule)] bg-[var(--paper)] p-8 text-center space-y-3">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--proof-red)]">404</p>
        <h1 className="font-serif text-3xl">Page not on file.</h1>
        <p className="text-sm text-[var(--ink-2)]">
          The requested dossier or workspace route could not be located.
        </p>
        <Link
          href="/desk"
          className="inline-block mt-2 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)]"
        >
          Return to Desk
        </Link>
      </div>
    </div>
  );
}
