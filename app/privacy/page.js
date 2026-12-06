import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen max-w-[760px] mx-auto px-6 py-10 space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <Link href="/" className="font-serif text-2xl">Footnote</Link>
        <Link href="/desk" className="font-mono text-xs underline">Open Workspace →</Link>
      </div>
      <h1 className="font-serif text-4xl">Privacy &amp; Data Ethics</h1>
      <div className="space-y-4 text-sm text-[var(--ink-2)] leading-relaxed">
        <p>
          <strong className="text-[var(--ink)]">Candidate CVs:</strong> Your PDF resume is parsed
          entirely inside your browser using <code>pdfjs-dist</code>. The raw PDF file is never
          uploaded to any server. Only the structured facts and Spikes you confirm are saved to
          your workspace.
        </p>
        <p>
          <strong className="text-[var(--ink)]">Founder Data:</strong> Footnote stores public
          business information only (company product summaries, public hiring links, official
          profiles, and dated public hooks). Personal phone numbers, home addresses, and family
          details are never collected.
        </p>
        <p>
          <strong className="text-[var(--ink)]">Email Safety:</strong> Raw founder email addresses
          are never committed to the repository or exposed in the UI. All test emails route
          exclusively to the server-configured owner test address.
        </p>
      </div>
    </div>
  );
}
