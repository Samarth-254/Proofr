import Link from 'next/link';

export default function RemovePage() {
  const removalEmail = process.env.NEXT_PUBLIC_REMOVAL_EMAIL || 'privacy@example.com';
  return (
    <div className="min-h-screen max-w-[760px] mx-auto px-6 py-10 space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <Link href="/" className="font-serif text-2xl">Footnote</Link>
        <Link href="/desk" className="font-mono text-xs underline">Open Workspace →</Link>
      </div>
      <h1 className="font-serif text-4xl">Request Profile Removal</h1>
      <p className="text-sm text-[var(--ink-2)] leading-relaxed">
        If you are a founder or startup team member and would like your public profile or domain
        excluded from Footnote, please send a brief note from your company domain to:
      </p>
      <div className="border border-[var(--ink)] bg-[var(--paper-2)] p-4 font-mono text-sm">
        <a
          href={`mailto:${removalEmail}?subject=Footnote%20Removal%20Request`}
          className="underline decoration-[var(--proof-red)]"
        >
          {removalEmail}
        </a>
      </div>
      <p className="text-xs text-[var(--ink-2)]">
        Requests are honored immediately; your domain and founder records will be purged from the
        canonical dataset and seeded database.
      </p>
    </div>
  );
}
