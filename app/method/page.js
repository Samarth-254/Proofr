import Link from 'next/link';
import fs from 'node:fs/promises';
import path from 'node:path';
import { EvidenceLadder } from '@/components/ui/ManuscriptPrimitives';
import DnsCheckWidget from '@/components/DnsCheckWidget';

export default async function MethodPage() {
  const bench = JSON.parse(
    await fs.readFile(path.join(process.cwd(), 'data', 'email-benchmark.json'), 'utf8')
  );
  let patternEval = null;
  try {
    patternEval = JSON.parse(
      await fs.readFile(path.join(process.cwd(), 'data', 'pattern-eval.json'), 'utf8')
    );
  } catch {}

  const tierMix = bench.tierMix || {};
  const totalFounders = bench.totals?.founders || 110;
  const sureCount = bench.totals?.sure ?? ((tierMix.T1_published_official || 0) + (tierMix.T2_handshake_accepted || 0));

  return (
    <div className="min-h-screen max-w-[960px] mx-auto px-6 py-10 space-y-10">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <Link href="/" className="font-serif text-2xl">Footnote</Link>
        <Link href="/discover" className="font-mono text-xs underline">Open Workspace →</Link>
      </div>

      <header>
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--proof-red)]">
          METHODOLOGY &amp; 5-TIER EMAIL SYSTEM
        </p>
        <h1 className="mt-1 font-serif text-4xl">
          How Footnote verifies <em className="italic text-[var(--proof-red)]">every</em> claim
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-2)]">
          Every fact is sourced and spot-checked. Zero search scraping, zero LinkedIn logins, and honest 5-tier email classification.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="border border-[var(--rule)] p-5 bg-[var(--paper)]">
          <h2 className="mb-4 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Email Evidence Ladder
          </h2>
          <EvidenceLadder activeLevel="smtp_accepted_non_catchall" />
        </div>

        <div className="border border-[var(--rule)] p-5 bg-[var(--paper)] space-y-3">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Tier Distribution ({totalFounders} Founders / {bench.totals?.uniqueDomains || 60} Domains)
          </h2>
          <ul className="space-y-1.5 font-mono text-xs">
            <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
              <span>T1 Published Official (Sure)</span>
              <span className="font-semibold">{tierMix.T1_published_official || 0}</span>
            </li>
            <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
              <span>T2 Handshake Accepted (Sure)</span>
              <span className="font-semibold">{tierMix.T2_handshake_accepted || 0}</span>
            </li>
            <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
              <span>T3 Pattern from 2+ Official</span>
              <span className="font-semibold">{tierMix.T3_pattern_from_2plus || 0}</span>
            </li>
            <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
              <span>T4 Pattern from 1 Official (Fallback)</span>
              <span className="font-semibold">{tierMix.T4_pattern_from_1 || 0}</span>
            </li>
            <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
              <span>T5 Prior Guess / Catch-All (Fallback)</span>
              <span className="font-semibold">{tierMix.T5_prior_guess || 0}</span>
            </li>
          </ul>
          <p className="text-xs text-[var(--ink-2)] pt-2">
            <strong>Sure = T1 + T2 ({sureCount}/{totalFounders}).</strong> Only T1–T3 route to direct email drafts; T4–T5 route to verified fallback channels (~60w outreach).
            {patternEval ? ` Leave-one-out accuracy on >=2 personal address domains: ${patternEval.hits}/${patternEval.n} (n=${patternEval.n}).` : ''}
          </p>
        </div>
      </section>

      <DnsCheckWidget />
    </div>
  );
}
