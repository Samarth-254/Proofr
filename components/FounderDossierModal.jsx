'use client';

import React, { useEffect } from 'react';
import { ExternalLink, FileText, Loader2, X } from 'lucide-react';
import { Chip, EmailProofPanel, EvidenceLadder } from './ui/ManuscriptPrimitives';

export default function FounderDossierModal({
  row,
  onClose,
  onGenerateDraft,
  draftBusy = false,
}) {
  useEffect(() => {
    if (!row) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  if (!row) return null;
  const { founder, startup, emailEvidence, score = 0, reasons = [] } = row;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`${founder.name} dossier`}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto border-2 border-[var(--ink)] bg-[var(--paper)] p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rule)] pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
              {startup.sector} · {startup.city} · {startup.stage}
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[var(--ink)]">
              {founder.name} — <em className="italic text-[var(--proof-red)]">{startup.name}</em>
            </h2>
            <p className="text-xs text-[var(--ink-2)]">
              {founder.role} · Match Score {score}/100
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={draftBusy}
              onClick={() => onGenerateDraft(founder.id)}
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
            >
              {draftBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
              {draftBusy ? 'Drafting…' : 'Generate Footnoted Draft →'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dossier"
              className="border border-[var(--rule)] p-2 text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--ink)]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <section className="space-y-2">
              <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                Why You Match ({score}/100)
              </h3>
              {reasons.length === 0 ? (
                <p className="text-xs text-[var(--ink-2)]">No direct overlap facts yet.</p>
              ) : (
                <div className="space-y-2">
                  {reasons.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-2 border-l-2 border-[var(--proof-red)] bg-[var(--paper-2)]/40 p-2.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Chip tone="red">{r.label}</Chip>
                          <span className="font-mono text-[10px] text-[var(--ink-2)]">+{r.points} pts</span>
                        </div>
                        <p className="mt-1 text-[var(--ink)]">{r.factText}</p>
                      </div>
                      <a
                        href={r.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 font-mono text-[10px] underline"
                      >
                        Source ↗
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-1.5">
              <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                Sourced Facts &amp; Background
              </h3>
              {[
                { label: 'PRODUCT', fact: startup.whatTheyBuild },
                { label: 'FUNDING', fact: startup.lastFunding },
                { label: 'TEAM', fact: startup.teamSizeBand },
                ...(founder.education || []).map((f) => ({ label: 'EDUCATION', fact: f })),
                ...(founder.pastCompanies || []).map((f) => ({ label: 'PAST WORK', fact: f })),
                ...(founder.priorExits || []).map((f) => ({ label: 'EXIT', fact: f })),
                ...(founder.bioFacts || []).map((f) => ({ label: 'BIO', fact: f })),
                ...(startup.stackSignals || []).map((f) => ({ label: 'STACK', fact: f })),
              ]
                .filter((item) => item.fact)
                .map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-baseline justify-between gap-2 border-b border-[var(--rule)]/60 py-1.5 text-xs"
                  >
                    <div>
                      <span className="font-mono text-[10px] uppercase text-[var(--ink-2)] mr-2">
                        {item.label}
                      </span>
                      <span>{item.fact.text}</span>
                    </div>
                    <a
                      href={item.fact.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 shrink-0 font-mono text-[10px] underline text-[var(--ink-2)] hover:text-[var(--proof-red)]"
                    >
                      Source <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                    </a>
                  </div>
                ))}
            </section>

            {(founder.publicHooks || []).length > 0 && (
              <section className="space-y-2">
                <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                  Dated Public Hooks (Last 18 Months)
                </h3>
                {founder.publicHooks.map((h, i) => (
                  <div key={i} className="border border-[var(--rule)] bg-[var(--paper-2)]/30 p-2.5 text-xs">
                    <div className="flex justify-between font-mono text-[10px] text-[var(--ink-2)]">
                      <span>
                        {h.kind.toUpperCase()} · {h.publishedAt}
                      </span>
                      <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        Source ↗
                      </a>
                    </div>
                    <p className="mt-1 font-semibold text-[var(--ink)]">{h.title}</p>
                    <p className="text-[var(--ink-2)]">{h.summary}</p>
                  </div>
                ))}
              </section>
            )}

            {(startup.hiringSignal?.roles || []).length > 0 && (
              <section className="space-y-1.5">
                <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                  Open Roles ({startup.hiringSignal.roles.length})
                </h3>
                <ul className="divide-y divide-[var(--rule)] text-xs">
                  {startup.hiringSignal.roles.slice(0, 5).map((r, i) => (
                    <li key={i} className="flex items-center justify-between py-1.5">
                      <span className="flex items-center gap-2">
                        {r.title}
                        {r.isInternFriendly && <Chip tone="verified">Entry-level</Chip>}
                      </span>
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] underline">
                        Apply ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5 border-t lg:border-t-0 lg:border-l border-[var(--rule)] pt-4 lg:pt-0 lg:pl-5">
            <div className="space-y-3">
              <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                Proof Panel &amp; Email Tier
              </h3>
              <EmailProofPanel emailEvidence={emailEvidence} domain={startup.domain} />
              <EvidenceLadder activeLevel={emailEvidence?.evidenceLevel || 'guess'} />
            </div>

            <div className="border-t border-[var(--rule)] pt-3 space-y-1.5 font-mono text-xs">
              <h3 className="text-[10px] uppercase tracking-widest text-[var(--ink-2)]">Channels</h3>
              <div>
                Website:{' '}
                <a href={startup.website} target="_blank" rel="noopener noreferrer" className="underline">
                  {startup.domain} ↗
                </a>
              </div>
              {founder.contactChannels?.careersUrl && (
                <div>
                  Careers:{' '}
                  <a
                    href={founder.contactChannels.careersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    Jobs Board ↗
                  </a>
                </div>
              )}
              {founder.contactChannels?.xUrl && (
                <div>
                  X:{' '}
                  <a href={founder.contactChannels.xUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {founder.contactChannels.xHandle || 'Profile'} ↗
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
