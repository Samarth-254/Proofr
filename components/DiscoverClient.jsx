'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, ListPlus, Search, X } from 'lucide-react';
import { Chip, EmptyState, EvidenceLadder, ProofStamp, SectionHeader } from './ui/ManuscriptPrimitives';

export default function DiscoverClient({ initialRows, initialLists, hasProfile }) {
  const router = useRouter();
  const [rows] = useState(initialRows);
  const [lists, setLists] = useState(initialLists);
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('All');
  const [stage, setStage] = useState('All');
  const [city, setCity] = useState('All');
  const [hiringFilter, setHiringFilter] = useState('All');
  const [proofFilter, setProofFilter] = useState('All');
  const [sortBy, setSortBy] = useState('score');
  const [compact, setCompact] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [selectedIds, setSelectedIds] = useState([]);
  const [targetListId, setTargetListId] = useState(lists[0]?.id || '');
  const [activeRow, setActiveRow] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setActiveRow(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = rows.filter(({ founder, startup, emailEvidence, reasons }) => {
      if (sector !== 'All' && startup.sector !== sector) return false;
      if (stage !== 'All' && startup.stage !== stage) return false;
      if (city !== 'All' && startup.city !== city) return false;
      if (hiringFilter === 'hiring' && !startup.hiringSignal?.isHiring) return false;
      if (hiringFilter === 'entry' && !startup.entryLevelFriendly?.flag) return false;
      if (proofFilter !== 'All' && (emailEvidence?.outcome || 'unknown') !== proofFilter) return false;
      if (q) {
        const hay = `${founder.name} ${startup.name} ${startup.whatTheyBuild?.text || ''} ${reasons.map((r) => r.label).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'company') {
      out.sort((a, b) => a.startup.name.localeCompare(b.startup.name));
    } else if (sortBy === 'hiring') {
      out.sort((a, b) => Number(b.startup.entryLevelFriendly?.flag) - Number(a.startup.entryLevelFriendly?.flag) || b.score - a.score);
    } else {
      out.sort((a, b) => b.score - a.score);
    }
    return out;
  }, [rows, search, sector, stage, city, hiringFilter, proofFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const paginatedRows = useMemo(
    () => filtered.slice(pageStart, pageStart + pageSize),
    [filtered, pageStart, pageSize]
  );

  function applySavedView(view) {
    setSector('All');
    setStage('All');
    setCity('All');
    setHiringFilter('All');
    setProofFilter('All');
    if (view === 'ai-entry') {
      setSector('AI');
      setHiringFilter('entry');
    } else if (view === 'delhi') {
      setCity('Delhi-NCR');
    } else if (view === 'verified-email') {
      setProofFilter('handshake_accepted');
    }
    setPage(1);
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function bulkAddToList() {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      let listId = targetListId;
      if (!listId) {
        const res = await fetch('/api/lists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create', name: 'Shortlist' }),
        });
        const d = await res.json();
        listId = d.list.id;
        setLists((prev) => [...prev, d.list]);
        setTargetListId(listId);
      }
      await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', listId, founderIds: selectedIds }),
      });
      setToast(`Added ${selectedIds.length} founder(s) to list.`);
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  }

  async function bulkGenerateDrafts() {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: selectedIds.slice(0, 20) }),
      });
      if (res.ok) {
        router.push('/drafts');
      }
    } finally {
      setBusy(false);
    }
  }

  async function quickDraftOne(founderId) {
    setBusy(true);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: [founderId] }),
      });
      if (res.ok) {
        router.push(`/drafts?founder=${encodeURIComponent(founderId)}`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="03 / THE FOUNDER LEDGER"
        title="Discover & rank founders"
        italicWord="rank"
        subtitle={
          hasProfile
            ? 'Ranked deterministically against your confirmed Spikes, skills, and background.'
            : 'Showing default ranking. Load the demo persona or upload your CV in Profile for personalized scoring.'
        }
        right={
          <button
            type="button"
            onClick={() => setCompact((v) => !v)}
            className="border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-1.5 font-mono text-xs"
          >
            Density: {compact ? 'Compact' : 'Editorial'}
          </button>
        }
      />

      {toast && (
        <div className="border border-[var(--verified)] bg-[var(--verified)]/10 px-4 py-2 font-mono text-xs text-[var(--verified)]">
          {toast}
        </div>
      )}

      {/* Saved Views + Search + Filters */}
      <div className="space-y-3 border border-[var(--rule)] bg-[var(--paper-2)]/40 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
            Saved Views:
          </span>
          <button type="button" onClick={() => applySavedView('all')} className="border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ink)]">
            All ({rows.length})
          </button>
          <button type="button" onClick={() => applySavedView('ai-entry')} className="border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ink)]">
            AI + Entry-level
          </button>
          <button type="button" onClick={() => applySavedView('delhi')} className="border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ink)]">
            Delhi-NCR
          </button>
          <button type="button" onClick={() => applySavedView('verified-email')} className="border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ink)]">
            SMTP Handshake Accepted
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <div className="lg:col-span-2 flex items-center gap-2 border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-[var(--ink-2)]" strokeWidth={1.5} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search founder, company, reason…"
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <select value={sector} onChange={(e) => { setSector(e.target.value); setPage(1); }} className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1.5 font-mono text-xs">
            <option value="All">Sector: All</option>
            {['AI', 'Devtools', 'Fintech', 'B2B SaaS', 'Consumer', 'Health', 'Climate', 'Hiring/Edtech'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }} className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1.5 font-mono text-xs">
            <option value="All">City: All</option>
            {['Bengaluru', 'Delhi-NCR', 'Mumbai', 'Hyderabad', 'Pune', 'Chennai'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={hiringFilter} onChange={(e) => { setHiringFilter(e.target.value); setPage(1); }} className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1.5 font-mono text-xs">
            <option value="All">Hiring: All</option>
            <option value="hiring">Actively Hiring</option>
            <option value="entry">Entry-level Friendly</option>
          </select>
          <select value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(1); }} className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1.5 font-mono text-xs">
            <option value="score">Sort: Match Score</option>
            <option value="hiring">Sort: Entry-level First</option>
            <option value="company">Sort: Company A–Z</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-[10px] text-[var(--ink-2)]">
          <span>PROOF STAMPS:</span>
          <span><strong className="text-[var(--verified)]">CONFIRMED</strong> = published on official site</span>
          <span><strong className="text-[var(--verified)]">LIKELY</strong> = pattern from official email</span>
          <span><strong className="text-[var(--caution)]">HANDSHAKE</strong> = SMTP accepted (non-catch-all MX)</span>
          <span><strong className="text-[var(--caution)]">UNVERIFIABLE</strong> = catch-all MX</span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--ink)] bg-[var(--highlight)]/40 px-4 py-2.5">
          <span className="font-mono text-xs font-semibold">
            {selectedIds.length} founder(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {lists.length > 0 && (
              <select
                value={targetListId}
                onChange={(e) => setTargetListId(e.target.value)}
                className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1 font-mono text-xs"
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={bulkAddToList}
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--paper)] px-3 py-1 font-mono text-xs hover:bg-[var(--paper-2)]"
            >
              <ListPlus className="h-3.5 w-3.5" strokeWidth={1.5} /> Add to List
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={bulkGenerateDrafts}
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-1 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.5} /> Generate Drafts
            </button>
          </div>
        </div>
      )}

      {/* Ledger Table */}
      {filtered.length === 0 ? (
        <EmptyState title="No founders match these filters." description="Widen your sector, city, or hiring filters." />
      ) : (
        <div className="overflow-x-auto border border-[var(--rule)] bg-[var(--paper)]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--rule)] bg-[var(--paper-2)]/60 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-2)]">
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all on current page"
                    checked={
                      paginatedRows.length > 0 &&
                      paginatedRows.every((r) => selectedIds.includes(r.founder.id))
                    }
                    onChange={(e) => {
                      const pageIds = paginatedRows.map((r) => r.founder.id);
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? [...new Set([...prev, ...pageIds])]
                          : prev.filter((id) => !pageIds.includes(id))
                      );
                    }}
                  />
                </th>
                <th className="p-3 w-14">Rank</th>
                <th className="p-3">Founder &amp; Company</th>
                <th className="p-3">Top Sourced Reason</th>
                <th className="p-3">Signals</th>
                <th className="p-3">Email Proof</th>
                <th className="p-3 text-right">Score</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {paginatedRows.map((row, idx) => {
                const { founder, startup, emailEvidence, score, reasons } = row;
                const topReason = reasons[0];
                const globalRank = pageStart + idx + 1;
                return (
                  <tr
                    key={founder.id}
                    onClick={() => setActiveRow(row)}
                    className="ledger-row-reveal cursor-pointer hover:bg-[var(--paper-2)]/50 transition-colors"
                    style={{ animationDelay: `${Math.min(idx, 12) * 18}ms` }}
                  >
                    <td
                      className={compact ? 'px-3 py-2' : 'p-3'}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(founder.id)}
                        onChange={() => toggleSelect(founder.id)}
                        aria-label={`Select ${founder.name}`}
                      />
                    </td>
                    <td className={compact ? 'px-3 py-2' : 'p-3'}>
                      <span className="font-serif text-2xl leading-none text-[var(--ink)]">
                        {String(globalRank).padStart(2, '0')}
                      </span>
                    </td>
                    <td className={compact ? 'px-3 py-2' : 'p-3'}>
                      <span className="font-semibold text-sm text-[var(--ink)] underline decoration-[var(--rule)]">
                        {founder.name}
                      </span>
                      <div className="text-xs text-[var(--ink-2)]">
                        {founder.role} · <span className="font-medium text-[var(--ink)]">{startup.name}</span> ({startup.city})
                      </div>
                    </td>
                    <td className={compact ? 'px-3 py-2 max-w-[240px]' : 'p-3 max-w-[260px]'}>
                      {topReason ? (
                        <div className="space-y-0.5">
                          <Chip>{topReason.label}</Chip>
                          {!compact && (
                            <p className="text-[11px] text-[var(--ink-2)] truncate">
                              {topReason.factText}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-[var(--ink-2)]">—</span>
                      )}
                    </td>
                    <td className={compact ? 'px-3 py-2' : 'p-3'}>
                      <div className="flex flex-wrap gap-1">
                        <Chip>{startup.sector}</Chip>
                        {startup.entryLevelFriendly?.flag ? (
                          <Chip tone="verified">Entry-level</Chip>
                        ) : startup.hiringSignal?.isHiring ? (
                          <Chip tone="neutral">Hiring</Chip>
                        ) : null}
                      </div>
                    </td>
                    <td className={compact ? 'px-3 py-2' : 'p-3'}>
                      <div className="flex flex-col items-start gap-1">
                        <ProofStamp outcome={emailEvidence?.outcome || 'unknown'} />
                        <span className="font-mono text-[10px] text-[var(--ink-2)]">
                          {emailEvidence?.maskedEmail || `—@${startup.domain}`}
                        </span>
                      </div>
                    </td>
                    <td className={`${compact ? 'px-3 py-2' : 'p-3'} text-right font-mono text-sm font-semibold`}>
                      {score}
                    </td>
                    <td
                      className={`${compact ? 'px-3 py-2' : 'p-3'} text-right`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => quickDraftOne(founder.id)}
                        className="border border-[var(--ink)] bg-[var(--paper-2)] px-2.5 py-1 font-mono text-[11px] hover:bg-[var(--ink)] hover:text-[var(--paper)] transition-colors disabled:opacity-50"
                      >
                        Draft →
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Pagination Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] bg-[var(--paper-2)]/40 px-4 py-3 font-mono text-xs">
            <div className="flex items-center gap-3 text-[var(--ink-2)]">
              <span>
                Showing <strong className="text-[var(--ink)]">{pageStart + 1}–{Math.min(pageStart + pageSize, filtered.length)}</strong> of{' '}
                <strong className="text-[var(--ink)]">{filtered.length}</strong> founders
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1 text-[11px] text-[var(--ink)]"
              >
                <option value={15}>15 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 hover:border-[var(--ink)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} /> Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`border px-2.5 py-1 ${
                    pNum === safePage
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] font-semibold'
                      : 'border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-2)] hover:border-[var(--ink)]'
                  }`}
                >
                  {pNum}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 hover:border-[var(--ink)] disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Founder Dossier Popup Modal */}
      {activeRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/45 p-4"
          onClick={() => setActiveRow(null)}
        >
          <div
            role="dialog"
            aria-label={`${activeRow.founder.name} dossier`}
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto border-2 border-[var(--ink)] bg-[var(--paper)] p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rule)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
                  {activeRow.startup.sector} · {activeRow.startup.city} · {activeRow.startup.stage}
                </p>
                <h2 className="mt-1 font-serif text-3xl text-[var(--ink)]">
                  {activeRow.founder.name} — <em className="italic text-[var(--proof-red)]">{activeRow.startup.name}</em>
                </h2>
                <p className="text-xs text-[var(--ink-2)]">
                  {activeRow.founder.role} · Match Score {activeRow.score}/100
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => quickDraftOne(activeRow.founder.id)}
                  className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {busy ? 'Drafting…' : 'Generate Footnoted Draft →'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRow(null)}
                  aria-label="Close dossier"
                  className="border border-[var(--rule)] p-2 text-[var(--ink-2)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-5">
                <section className="space-y-2">
                  <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                    Why You Match ({activeRow.score}/100)
                  </h3>
                  {activeRow.reasons.length === 0 ? (
                    <p className="text-xs text-[var(--ink-2)]">No direct overlap facts yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {activeRow.reasons.map((r, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 border-l-2 border-[var(--proof-red)] bg-[var(--paper-2)]/40 p-2.5 text-xs">
                          <div>
                            <div className="flex items-center gap-2">
                              <Chip tone="red">{r.label}</Chip>
                              <span className="font-mono text-[10px] text-[var(--ink-2)]">+{r.points} pts</span>
                            </div>
                            <p className="mt-1 text-[var(--ink)]">{r.factText}</p>
                          </div>
                          <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 font-mono text-[10px] underline">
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
                    { label: 'PRODUCT', fact: activeRow.startup.whatTheyBuild },
                    { label: 'FUNDING', fact: activeRow.startup.lastFunding },
                    { label: 'TEAM', fact: activeRow.startup.teamSizeBand },
                    ...(activeRow.founder.education || []).map((f) => ({ label: 'EDUCATION', fact: f })),
                    ...(activeRow.founder.pastCompanies || []).map((f) => ({ label: 'PAST WORK', fact: f })),
                    ...(activeRow.founder.priorExits || []).map((f) => ({ label: 'EXIT', fact: f })),
                    ...(activeRow.founder.bioFacts || []).map((f) => ({ label: 'BIO', fact: f })),
                    ...(activeRow.startup.stackSignals || []).map((f) => ({ label: 'STACK', fact: f })),
                  ]
                    .filter((item) => item.fact)
                    .map((item, idx) => (
                      <div key={idx} className="flex items-baseline justify-between gap-2 border-b border-[var(--rule)]/60 py-1.5 text-xs">
                        <div>
                          <span className="font-mono text-[10px] uppercase text-[var(--ink-2)] mr-2">{item.label}</span>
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

                {(activeRow.founder.publicHooks || []).length > 0 && (
                  <section className="space-y-2">
                    <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                      Dated Public Hooks (Last 18 Months)
                    </h3>
                    {activeRow.founder.publicHooks.map((h, i) => (
                      <div key={i} className="border border-[var(--rule)] bg-[var(--paper-2)]/30 p-2.5 text-xs">
                        <div className="flex justify-between font-mono text-[10px] text-[var(--ink-2)]">
                          <span>{h.kind.toUpperCase()} · {h.publishedAt}</span>
                          <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Source ↗</a>
                        </div>
                        <p className="mt-1 font-semibold text-[var(--ink)]">{h.title}</p>
                        <p className="text-[var(--ink-2)]">{h.summary}</p>
                      </div>
                    ))}
                  </section>
                )}

                {(activeRow.startup.hiringSignal?.roles || []).length > 0 && (
                  <section className="space-y-1.5">
                    <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                      Open Roles ({activeRow.startup.hiringSignal.roles.length})
                    </h3>
                    <ul className="divide-y divide-[var(--rule)] text-xs">
                      {activeRow.startup.hiringSignal.roles.slice(0, 5).map((r, i) => (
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
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                      Email Evidence
                    </h3>
                    <ProofStamp outcome={activeRow.emailEvidence?.outcome || 'unknown'} />
                  </div>
                  <div className="border border-[var(--rule)] bg-[var(--paper-2)]/50 p-3 font-mono text-xs space-y-1">
                    <div>Masked: <strong>{activeRow.emailEvidence?.maskedEmail || `—@${activeRow.startup.domain}`}</strong></div>
                    <div>Provider: {activeRow.emailEvidence?.mxProvider || 'Unknown'}</div>
                    <div>SPF: {activeRow.emailEvidence?.hasSpf ? 'present' : 'missing'} · DMARC: {activeRow.emailEvidence?.hasDmarc ? 'present' : 'missing'}</div>
                  </div>
                  <p className="text-xs text-[var(--ink-2)]">{activeRow.emailEvidence?.reason || 'Not probed.'}</p>
                  <EvidenceLadder activeLevel={activeRow.emailEvidence?.evidenceLevel || 'guess'} />
                </div>

                <div className="border-t border-[var(--rule)] pt-3 space-y-1.5 font-mono text-xs">
                  <h3 className="text-[10px] uppercase tracking-widest text-[var(--ink-2)]">Channels</h3>
                  <div>
                    Website:{' '}
                    <a href={activeRow.startup.website} target="_blank" rel="noopener noreferrer" className="underline">
                      {activeRow.startup.domain} ↗
                    </a>
                  </div>
                  {activeRow.founder.contactChannels?.careersUrl && (
                    <div>
                      Careers:{' '}
                      <a href={activeRow.founder.contactChannels.careersUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        Jobs Board ↗
                      </a>
                    </div>
                  )}
                  {activeRow.founder.contactChannels?.xUrl && (
                    <div>
                      X:{' '}
                      <a href={activeRow.founder.contactChannels.xUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        {activeRow.founder.contactChannels.xHandle || 'Profile'} ↗
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
