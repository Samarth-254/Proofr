import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, ArrowLeft } from 'lucide-react';
import AppShell from '@/components/AppShell';
import DossierActions from '@/components/DossierActions';
import {
  Chip,
  EvidenceLadder,
  ProofStamp,
  SectionHeader,
} from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';
import { scoreFounderMatch } from '@/lib/services/matcher';

export const dynamic = 'force-dynamic';

function FactRow({ label, fact }) {
  if (!fact) return null;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)]/60 py-2 text-sm">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-2)] mr-2">
          {label}
        </span>
        <span className="text-[var(--ink)]">{fact.text}</span>
      </div>
      <a
        href={fact.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-2)] underline hover:text-[var(--proof-red)]"
      >
        Source ({fact.confidence}) <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
      </a>
    </div>
  );
}

export default async function DossierDetailPage({ params }) {
  const { id } = await params;
  const ctx = await getPageContext();
  const [profile, startups, founders, evidenceMap] = await Promise.all([
    ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
    ctx.repo.getStartups(),
    ctx.repo.getFounders(),
    ctx.repo.getEmailEvidenceMap(),
  ]);

  const founder = founders.find((f) => f.id === id);
  if (!founder) notFound();

  const startup = startups.find((s) => s.id === founder.startupId);
  if (!startup) notFound();

  const emailEvidence = evidenceMap[founder.id] || null;
  const match = scoreFounderMatch(profile, startup, founder, emailEvidence);

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <div className="mb-4">
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--ink-2)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} /> Back to Discover Ledger
        </Link>
      </div>

      <SectionHeader
        eyebrow={`04 / DOSSIER · ${startup.sector.toUpperCase()} · ${startup.city.toUpperCase()}`}
        title={`${founder.name} — ${startup.name}`}
        italicWord={startup.name}
        subtitle={`${founder.role} · ${startup.stage} · Match Score ${match.score}/100`}
        right={<DossierActions founderId={founder.id} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 cols: Why You Match, Facts, Hooks, Hiring */}
        <div className="lg:col-span-8 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Why You Match (Score {match.score}/100)
            </h2>
            {match.reasons.length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">
                Add your background in Profile to compute personalized match reasons.
              </p>
            ) : (
              <div className="space-y-2.5">
                {match.reasons.map((r, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 border-l-2 border-[var(--proof-red)] bg-[var(--paper-2)]/40 p-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Chip tone="red">{r.label}</Chip>
                        <span className="font-mono text-[10px] text-[var(--ink-2)]">+{r.points} pts</span>
                      </div>
                      <p className="mt-1 text-sm text-[var(--ink)]">{r.factText}</p>
                    </div>
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 font-mono text-[10px] underline text-[var(--ink-2)] hover:text-[var(--proof-red)]"
                    >
                      Source ↗
                    </a>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Sourced Facts &amp; Background
            </h2>
            <FactRow label="PRODUCT" fact={startup.whatTheyBuild} />
            <FactRow label="FUNDING" fact={startup.lastFunding} />
            <FactRow label="TEAM" fact={startup.teamSizeBand} />
            {(founder.education || []).map((e, i) => (
              <FactRow key={`edu-${i}`} label="EDUCATION" fact={e} />
            ))}
            {(founder.pastCompanies || []).map((c, i) => (
              <FactRow key={`past-${i}`} label="PAST COMPANY" fact={c} />
            ))}
            {(founder.priorExits || []).map((x, i) => (
              <FactRow key={`exit-${i}`} label="PRIOR EXIT" fact={x} />
            ))}
            {(founder.bioFacts || []).map((b, i) => (
              <FactRow key={`bio-${i}`} label="BIO" fact={b} />
            ))}
            {(startup.stackSignals || []).map((s, i) => (
              <FactRow key={`stk-${i}`} label="STACK" fact={s} />
            ))}
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Dated Public Hooks (Last 18 Months)
            </h2>
            {(founder.publicHooks || []).length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">
                No dated public hook in the last 18 months on file.
              </p>
            ) : (
              <div className="space-y-3">
                {founder.publicHooks.map((h, i) => (
                  <div key={i} className="border border-[var(--rule)] bg-[var(--paper-2)]/30 p-3">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-2)]">
                      <span>{h.kind.toUpperCase()} · {h.publishedAt}</span>
                      <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--proof-red)]">
                        Open Source ↗
                      </a>
                    </div>
                    <p className="mt-1 font-semibold text-sm text-[var(--ink)]">{h.title}</p>
                    <p className="mt-0.5 text-xs text-[var(--ink-2)]">{h.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Hiring &amp; Roles ({startup.hiringSignal?.roles?.length || 0})
            </h2>
            {(startup.hiringSignal?.roles || []).length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">No open engineering roles parsed from public boards.</p>
            ) : (
              <ul className="divide-y divide-[var(--rule)]">
                {startup.hiringSignal.roles.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span>{r.title}</span>
                      {r.isInternFriendly && <Chip tone="verified">Entry-level friendly</Chip>}
                    </div>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] underline">
                      Role ↗
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right 4 cols: Contact Channels & Email Evidence Ladder */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
                Email Evidence
              </h2>
              <ProofStamp outcome={emailEvidence?.outcome || 'unknown'} size="lg" />
            </div>
            <div className="border border-[var(--rule)] bg-[var(--paper-2)]/50 p-3 font-mono text-xs space-y-1">
              <div>Masked: <strong>{emailEvidence?.maskedEmail || `—@${startup.domain}`}</strong></div>
              <div>Provider: {emailEvidence?.mxProvider || 'Unknown'}</div>
              <div>SPF: {emailEvidence?.hasSpf ? 'present' : 'missing'} · DMARC: {emailEvidence?.hasDmarc ? 'present' : 'missing'}</div>
            </div>
            <p className="text-xs text-[var(--ink-2)]">{emailEvidence?.reason || 'Not yet probed.'}</p>
            <EvidenceLadder activeLevel={emailEvidence?.evidenceLevel || 'guess'} />
          </div>

          <div className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-2.5">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Public Contact Channels
            </h2>
            <ul className="space-y-1.5 font-mono text-xs">
              <li>
                Website:{' '}
                <a href={startup.website} target="_blank" rel="noopener noreferrer" className="underline">
                  {startup.domain} ↗
                </a>
              </li>
              {founder.contactChannels?.careersUrl && (
                <li>
                  Careers:{' '}
                  <a href={founder.contactChannels.careersUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    Jobs board ↗
                  </a>
                </li>
              )}
              {founder.contactChannels?.xUrl && (
                <li>
                  X / Twitter:{' '}
                  <a href={founder.contactChannels.xUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {founder.contactChannels.xHandle || 'Profile'} ↗
                  </a>
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
