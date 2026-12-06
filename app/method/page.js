import Link from 'next/link';
import fs from 'node:fs/promises';
import path from 'node:path';
import { EvidenceLadder } from '@/components/ui/ManuscriptPrimitives';
import DnsCheckWidget from '@/components/DnsCheckWidget';

export default async function MethodPage() {
  const bench = JSON.parse(
    await fs.readFile(path.join(process.cwd(), 'data', 'email-benchmark.json'), 'utf8')
  );

  return (
    <div className="min-h-screen max-w-[960px] mx-auto px-6 py-10 space-y-10">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <Link href="/" className="font-serif text-2xl">Footnote</Link>
        <Link href="/desk" className="font-mono text-xs underline">Open Workspace →</Link>
      </div>

      <header>
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--proof-red)]">
          METHODOLOGY &amp; EVIDENCE LADDER
        </p>
        <h1 className="mt-1 font-serif text-4xl">
          How Footnote verifies <em className="italic text-[var(--proof-red)]">every</em> claim
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-2)]">
          Zero LinkedIn scraping, zero invented facts, and honest email-deliverability calibration.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="border border-[var(--rule)] p-5 bg-[var(--paper)]">
          <h2 className="mb-4 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Email Evidence Ladder
          </h2>
          <EvidenceLadder activeLevel="pattern_inferred" />
        </div>

        <div className="border border-[var(--rule)] p-5 bg-[var(--paper)] space-y-3">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Observed Benchmark ({bench.totals.founders} Founders / {bench.totals.uniqueDomains} Domains)
          </h2>
          <ul className="space-y-1.5 font-mono text-xs">
            {Object.entries(bench.outcomeMix).map(([k, v]) => (
              <li key={k} className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                <span>{k}</span>
                <span className="font-semibold">{v}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[var(--ink-2)] pt-2">
            51.8% of founders sit on Google Workspace domains that accepted random probes
            (40/54 Workspace domains vs 0/5 M365/Custom). Footnote labels these{' '}
            <code>catch_all_unverifiable</code> rather than falsely claiming verification.
          </p>
        </div>
      </section>

      <DnsCheckWidget />
    </div>
  );
}
