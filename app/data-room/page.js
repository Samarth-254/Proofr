import fs from 'node:fs/promises';
import path from 'node:path';
import AppShell from '@/components/AppShell';
import { EvidenceLadder, SectionHeader } from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function DataRoomPage() {
  const ctx = await getPageContext();
  const dataDir = path.join(process.cwd(), 'data');

  const [bench, candidates] = await Promise.all([
    fs.readFile(path.join(dataDir, 'email-benchmark.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(dataDir, 'raw', 'candidates.json'), 'utf8').then(JSON.parse),
  ]);

  const rejected = candidates.filter((c) => c.status === 'rejected');
  const rejectCounts = {};
  for (const r of rejected) {
    const key = (r.rejectReason || 'Other').split('(')[0].trim();
    rejectCounts[key] = (rejectCounts[key] || 0) + 1;
  }

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <SectionHeader
        eyebrow="10 / AUDITABLE DATA ROOM"
        title="Sources, rules & email benchmark"
        italicWord="benchmark"
        subtitle="Full transparency on how every startup, founder fact, and email confidence label was obtained."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              1. Selection &amp; Sourcing Rules
            </h2>
            <ul className="list-disc pl-5 text-sm text-[var(--ink-2)] space-y-1.5">
              <li><strong className="text-[var(--ink)]">Permitted public sources only:</strong> Y Combinator public directory, official company sites &amp; RSS/sitemaps, public Greenhouse/Lever/Ashby boards, Hacker News Algolia API.</li>
              <li><strong className="text-[var(--ink)]">Zero LinkedIn scraping:</strong> No authenticated logins, no purchased/leaked databases, no personal phone/home addresses.</li>
              <li><strong className="text-[var(--ink)]">100% sourced facts:</strong> Every fact carries <code>{'{ text, sourceUrl, confidence }'}</code>. Hooks are strictly dated within the last 18 months.</li>
              <li><strong className="text-[var(--ink)]">Masked emails only:</strong> Raw patterns live in gitignored <code>/private</code>; repo and Neon store masked emails (<code>p***@domain</code>).</li>
            </ul>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              2. Rejected Candidates ({rejected.length} of {candidates.length} discovered)
            </h2>
            <ul className="space-y-1.5 font-mono text-xs">
              {Object.entries(rejectCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([reason, count]) => (
                  <li key={reason} className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                    <span className="text-[var(--ink)]">{reason}</span>
                    <span className="font-semibold">{count}</span>
                  </li>
                ))}
            </ul>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              3. Cost-per-1,000-Founders Model (Assumptions — verify current prices)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rule)] text-[var(--ink-2)]">
                    <th className="py-2">Pipeline</th>
                    <th className="py-2">Est. Cost / 1k</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)]">
                  <tr>
                    <td className="py-2 font-semibold">Footnote In-House</td>
                    <td className="py-2">$0 API</td>
                    <td className="py-2">38.2% resolved free; 51.8% catch-all</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold">Verification API (list)</td>
                    <td className="py-2">~$6–$13 / 1k</td>
                    <td className="py-2">Verify current prices; cannot bypass catch-all</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold">Finder Credits (list)</td>
                    <td className="py-2">~$17+ / 1k</td>
                    <td className="py-2">Verify current prices; useful only on catch-all</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Evidence Ladder
            </h2>
            <EvidenceLadder activeLevel="smtp_accepted_non_catchall" />
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Calibration &amp; Catch-All Analysis
            </h2>
            <p className="text-xs text-[var(--ink-2)] leading-relaxed">
              On non-catch-all domains (where random negative controls were rejected), positive
              controls achieved <strong className="text-[var(--ink)]">10/11 (90.9%)</strong>{' '}
              acceptance (<strong className="text-[var(--ink)]">10/10</strong> on Google Workspace,{' '}
              <strong className="text-[var(--ink)]">0/1</strong> on Microsoft 365; M365 is treated as
              probe-unreliable and mapped to <code>unknown</code>). Every domain accepting the
              random probe in our sample (40/40) used Google Workspace (40/54 Workspace domains vs
              0/5 M365/Custom); a 10-domain re-test with a different <code>MAIL FROM</code> on the
              same network returned 10/10 <code>250</code>. Possible causes include domain-level
              catch-all routing, Google MX deferred-reject behavior, or single-IP probe effects.
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
