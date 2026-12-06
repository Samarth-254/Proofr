import fs from 'node:fs/promises';
import path from 'node:path';
import AppShell from '@/components/AppShell';
import { EvidenceLadder, SectionHeader } from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

async function readOptionalJson(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export default async function DataRoomPage() {
  const ctx = await getPageContext();
  const dataDir = path.join(process.cwd(), 'data');

  const [bench, candidates, lastRun, patternEval, thirdParty] = await Promise.all([
    readOptionalJson(path.join(dataDir, 'email-benchmark.json')),
    readOptionalJson(path.join(dataDir, 'raw', 'candidates.json')),
    readOptionalJson(path.join(dataDir, 'last-run.json')),
    readOptionalJson(path.join(dataDir, 'pattern-eval.json')),
    readOptionalJson(path.join(dataDir, 'baseline-thirdparty.json')),
  ]);

  const candList = candidates || [];
  const rejected = candList.filter((c) => c.status === 'rejected');
  const rejectCounts = {};
  for (const r of rejected) {
    const key = (r.rejectReason || 'Other').split('(')[0].trim();
    rejectCounts[key] = (rejectCounts[key] || 0) + 1;
  }

  const tierMix = bench?.tierMix || {};
  const totalFounders = bench?.totals?.founders || 110;
  const sureCount = bench?.totals?.sure ?? ((tierMix.T1_published_official || 0) + (tierMix.T2_handshake_accepted || 0));
  const nonSureCount = Math.max(0, totalFounders - sureCount);
  const nonSurePct = totalFounders > 0 ? ((nonSureCount / totalFounders) * 100).toFixed(1) : '0.0';
  const blendedFinderCost = ((nonSureCount / totalFounders) * 17).toFixed(2);
  const blendedVerifierCost = ((nonSureCount / totalFounders) * 8.5).toFixed(2);

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <SectionHeader
        eyebrow="10 / AUDITABLE DATA ROOM"
        title="Sources, pipeline & email benchmark"
        italicWord="benchmark"
        subtitle="Full transparency on how every startup, founder fact, tier label, and pipeline run was produced."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              1. Selection &amp; Sourcing Rules
            </h2>
            <ul className="list-disc pl-5 text-sm text-[var(--ink-2)] space-y-1.5">
              <li><strong className="text-[var(--ink)]">Permitted public sources only:</strong> Y Combinator public directory, official company sites (<code>/privacy</code>, <code>/terms</code>, <code>/grievance</code>, <code>/contact</code>, <code>/about</code>, <code>/careers</code>, <code>security.txt</code>, <code>humans.txt</code>) &amp; sitemaps (robots.txt respected), public ATS boards, HN Algolia API.</li>
              <li><strong className="text-[var(--ink)]">Zero search scraping or logins:</strong> No search-engine automation, no LinkedIn scraping, no GitHub commit emails, no purchased/leaked databases.</li>
              <li><strong className="text-[var(--ink)]">Sourced &amp; spot-checked facts:</strong> Every fact carries <code>{'{ text, sourceUrl, confidence, firstSeenAt, lastSeenAt, status }'}</code>. Hooks are dated within 18 months.</li>
              <li><strong className="text-[var(--ink)]">Masked emails only:</strong> Raw patterns live in gitignored <code>/private</code>; repo and Neon store masked emails (<code>p***@domain</code>).</li>
            </ul>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              2. Latest Pipeline Run ({lastRun ? `${lastRun.durationMs}ms · ${lastRun.runId}` : 'Not run yet'})
            </h2>
            {lastRun ? (
              <>
                <div className="font-mono text-[11px] text-[var(--ink-2)] flex flex-wrap gap-x-4 gap-y-1">
                  <span>Finished: {String(lastRun.finishedAt || '').slice(0, 19).replace('T', ' ')} UTC</span>
                  <span>Offline: {String(Boolean(lastRun.flags?.offline))}</span>
                  <span>Credits spent: {lastRun.creditsSpent ?? 0}</span>
                  <span>Reproduce: <code>npm run pipeline:offline</code></span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--rule)] text-[var(--ink-2)]">
                        <th className="py-1.5">Stage</th>
                        <th className="py-1.5">TTL</th>
                        <th className="py-1.5">+Add</th>
                        <th className="py-1.5">~Upd</th>
                        <th className="py-1.5">=Unch</th>
                        <th className="py-1.5">Stale</th>
                        <th className="py-1.5">Err</th>
                        <th className="py-1.5">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rule)]">
                      {(lastRun.stages || []).map((st) => (
                        <tr key={st.name}>
                          <td className="py-1.5 font-semibold">{st.name}{st.skipped ? ' (skip)' : ''}</td>
                          <td className="py-1.5">{st.ttlDays}d</td>
                          <td className="py-1.5">{st.added}</td>
                          <td className="py-1.5">{st.updated}</td>
                          <td className="py-1.5">{st.unchanged}</td>
                          <td className="py-1.5">{st.stale}</td>
                          <td className="py-1.5">{st.failed}</td>
                          <td className="py-1.5">{st.durationMs}ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--ink-2)]">Run <code>npm run pipeline:offline</code> to populate run metrics.</p>
            )}
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              3. Rejected Candidates ({rejected.length} of {candList.length} discovered)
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
              4. Cost-per-1,000-Founders Model (Verify current prices)
            </h2>
            <p className="text-xs text-[var(--ink-2)]">
              Assumptions: Finder credits ~$17 / 1,000 and Verifier checks ~$8.50 / 1,000 at list price (verify current vendor prices), applied <strong>only to founders who are not T1/T2</strong> ({nonSureCount}/{totalFounders} = {nonSurePct}%). Note: third-party verifiers mostly return <code>accept-all</code> on catch-all domains, so paid verification does not resolve that group.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--rule)] text-[var(--ink-2)]">
                    <th className="py-2">Layer</th>
                    <th className="py-2">Est. Cost / 1k</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)]">
                  <tr>
                    <td className="py-2 font-semibold">Independent Pipeline (T1–T5)</td>
                    <td className="py-2">$0 API</td>
                    <td className="py-2">Sure (T1+T2): {sureCount}/{totalFounders}; remaining routed cleanly via T3 or fallback channels.</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold">+ Paid Verifier (non-T1/T2)</td>
                    <td className="py-2">~${blendedVerifierCost} / 1k blended</td>
                    <td className="py-2">At $8.50/1k list price; still returns accept-all on most catch-all Workspace domains.</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold">+ Finder Credits (non-T1/T2)</td>
                    <td className="py-2">~${blendedFinderCost} / 1k blended</td>
                    <td className="py-2">At $17/1k list price; cached per (provider, name, domain) via optional CLI <code>--finders</code>.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              5. Coverage by Email Tier (n = {totalFounders})
            </h2>
            <ul className="space-y-1.5 font-mono text-xs">
              <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                <span>T1 Published Official (Sure)</span>
                <strong>{tierMix.T1_published_official || 0}</strong>
              </li>
              <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                <span>T2 Handshake Accepted (Sure)</span>
                <strong>{tierMix.T2_handshake_accepted || 0}</strong>
              </li>
              <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                <span>T3 Pattern from 2+ Official Emails</span>
                <strong>{tierMix.T3_pattern_from_2plus || 0}</strong>
              </li>
              <li className="flex justify-between border-b border-[var(--rule)]/50 pb-1">
                <span>T4 Pattern from 1 Official Email (Fallback)</span>
                <strong>{tierMix.T4_pattern_from_1 || 0}</strong>
              </li>
              <li className="flex justify-between pb-1">
                <span>T5 Prior Guess / Catch-All / Unknown (Fallback)</span>
                <strong>{tierMix.T5_prior_guess || 0}</strong>
              </li>
            </ul>
            <p className="text-[11px] text-[var(--ink-2)]">
              Headline numbers reflect independent layers only. Composer gates full outreach drafts to T1–T3 and routes T4/T5 to fallback channels (~60 words).
            </p>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Evidence Ladder
            </h2>
            <EvidenceLadder activeLevel="smtp_accepted_non_catchall" />
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Leave-One-Out Pattern Eval &amp; Prior
            </h2>
            {patternEval ? (
              <div className="space-y-2 text-xs text-[var(--ink-2)]">
                <p>
                  Leave-one-out on domains with &gt;=2 published personal emails:{' '}
                  <strong className="text-[var(--ink)]">
                    {patternEval.hits}/{patternEval.n}
                  </strong>{' '}
                  ({patternEval.hitRate !== null ? `${(patternEval.hitRate * 100).toFixed(1)}%` : 'N/A'},{' '}
                  across {patternEval.domainsTested} domains, n = {patternEval.n}).
                </p>
                <p>
                  Dataset prior across {patternEval.prior?.totalPublishedPersonal || 0} personal addresses: best format{' '}
                  <code>{patternEval.prior?.bestPriorFormat || 'first'}</code>.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-2)]">Not evaluated yet.</p>
            )}
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Calibration &amp; Catch-All Analysis
            </h2>
            <p className="text-xs text-[var(--ink-2)] leading-relaxed">
              Positive-control checks on catch-all domains are trivial (all addresses return 250). Evaluating positive controls <strong>only on domains where the random negative control was rejected</strong> yields{' '}
              <code>n = {bench?.calibration?.positiveControlsNonCatchAll?.domainsTested ?? 2}</code> domain checks cleanly; Microsoft 365 probes rejected known controls and are flagged <code>probe_unreliable</code> (mapped to <code>unknown</code>).
              Observed catch-all rates by provider: Google Workspace <code>40/54</code>, Microsoft 365 <code>0/4</code>, Custom/Other <code>0/1</code>. All probes were run from a single network (no independent multi-network re-test yet); possible causes include domain-level catch-all policies, provider anti-enumeration behavior, or probe-IP reputation.
            </p>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-2">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Third-Party Baseline (Separate)
            </h2>
            {thirdParty && thirdParty.nChecked > 0 ? (
              <p className="text-xs text-[var(--ink-2)]">
                Agreement with optional third-party finder (n = {thirdParty.nComparable}):{' '}
                <strong>{thirdParty.agreedOnMasked}/{thirdParty.nComparable}</strong>. Never overwrites independent tiers.
              </p>
            ) : (
              <p className="text-xs text-[var(--ink-2)]">
                Off by default (n = 0). Run <code>npm run pipeline -- --finders --max-credits 20</code> with API keys to populate.
              </p>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
