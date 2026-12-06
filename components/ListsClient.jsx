'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Loader2, Plus, Trash2, Download } from 'lucide-react';
import { scoreFounderMatch } from '@/lib/services/matcher';
import FounderDossierModal from './FounderDossierModal';
import { EmptyState, ProofStamp, SectionHeader } from './ui/ManuscriptPrimitives';

export default function ListsClient({ initialLists, founders, startups, evidenceMap, profile = null }) {
  const router = useRouter();
  const inputRef = useRef(null);
  const [lists, setLists] = useState(initialLists);
  const [newName, setNewName] = useState('');
  const [busyAction, setBusyAction] = useState(null);
  const [toast, setToast] = useState(null);
  const [activeRow, setActiveRow] = useState(null);

  const fMap = useMemo(() => new Map(founders.map((f) => [f.id, f])), [founders]);
  const sMap = useMemo(() => new Map(startups.map((s) => [s.id, s])), [startups]);

  async function createList(e) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setToast({ type: 'error', msg: 'Please enter a list name first.' });
      inputRef.current?.focus();
      return;
    }
    setToast(null);
    setBusyAction('create');
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', name: trimmed }),
      });
      const d = await res.json();
      if (d.list) {
        setLists((prev) => [...prev, d.list]);
        setNewName('');
        setToast({ type: 'ok', msg: `Created list "${d.list.name}".` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteList(listId) {
    setBusyAction(`delete:${listId}`);
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', listId }),
      });
      const d = await res.json();
      if (d.lists) setLists(d.lists);
    } finally {
      setBusyAction(null);
    }
  }

  async function removeMember(listId, founderId) {
    setBusyAction(`remove:${listId}:${founderId}`);
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove', listId, founderId }),
      });
      const d = await res.json();
      if (d.lists) setLists(d.lists);
    } finally {
      setBusyAction(null);
    }
  }

  async function generateForList(listId, founderIds) {
    if (founderIds.length === 0) return;
    setBusyAction(`draft:${listId}`);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: founderIds.slice(0, 20) }),
      });
      if (res.ok) router.push('/drafts');
    } finally {
      setBusyAction(null);
    }
  }

  async function quickDraftOne(founderId) {
    setBusyAction(`modal-draft:${founderId}`);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: [founderId] }),
      });
      if (res.ok) router.push(`/drafts?founder=${encodeURIComponent(founderId)}`);
    } finally {
      setBusyAction(null);
    }
  }

  function openFounderPopup(founder, startup, ev) {
    const match = scoreFounderMatch(profile, startup, founder, ev);
    setActiveRow({
      founder,
      startup,
      emailEvidence: ev || null,
      score: match.score,
      reasons: match.reasons,
    });
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="05 / TARGET LISTS"
        title="Curated founder lists"
        italicWord="lists"
        subtitle="Group shortlisted founders by thesis, city, or hiring status. Click any founder row to inspect their dossier."
        right={
          <a
            href="/api/export?format=json"
            className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} /> Export JSON
          </a>
        }
      />

      {toast && (
        <div
          className={`border px-4 py-2 font-mono text-xs ${
            toast.type === 'error'
              ? 'border-[var(--proof-red)] bg-[var(--proof-red)]/10 text-[var(--proof-red)]'
              : 'border-[var(--verified)] bg-[var(--verified)]/10 text-[var(--verified)]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <form onSubmit={createList} className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            if (toast?.type === 'error') setToast(null);
          }}
          placeholder="New list name (e.g. AI, Bengaluru, entry-level)…"
          className="flex-1 min-w-[240px] border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={Boolean(busyAction)}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
        >
          {busyAction === 'create' ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />}
          {busyAction === 'create' ? 'Creating…' : 'Create List'}
        </button>
      </form>

      {lists.length === 0 ? (
        <EmptyState
          title="No target lists yet."
          description="Create a list above or select founders in Discover to add them."
          action={
            <Link href="/discover" className="font-mono text-xs underline">
              Go to Discover →
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {lists.map((list) => (
            <section key={list.id} className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-3">
                <div>
                  <h2 className="font-serif text-2xl">{list.name}</h2>
                  <p className="font-mono text-[11px] text-[var(--ink-2)]">
                    {list.founderIds.length} founder(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || list.founderIds.length === 0}
                    onClick={() => generateForList(list.id, list.founderIds)}
                    className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-40"
                  >
                    {busyAction === `draft:${list.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === `draft:${list.id}` ? 'Drafting…' : 'Draft All'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => deleteList(list.id)}
                    className="border border-[var(--rule)] p-1.5 text-[var(--ink-2)] hover:text-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-40"
                    aria-label="Delete list"
                  >
                    {busyAction === `delete:${list.id}` ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Trash2 className="h-4 w-4" strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              {list.founderIds.length === 0 ? (
                <p className="text-xs text-[var(--ink-2)]">
                  Empty list. Add founders from <Link href="/discover" className="underline">Discover</Link>.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--rule)]">
                  {list.founderIds.map((fid) => {
                    const f = fMap.get(fid);
                    const s = f ? sMap.get(f.startupId) : null;
                    const ev = evidenceMap[fid];
                    if (!f || !s) return null;
                    return (
                      <li
                        key={fid}
                        role="button"
                        tabIndex={0}
                        onClick={() => openFounderPopup(f, s, ev)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openFounderPopup(f, s, ev);
                          }
                        }}
                        className="flex items-center justify-between gap-3 px-2 py-2.5 text-sm hover:bg-[var(--paper-2)]/50 cursor-pointer transition-colors"
                      >
                        <div>
                          <span className="font-semibold underline decoration-[var(--rule)]">
                            {f.name}
                          </span>{' '}
                          <span className="text-[var(--ink-2)]">· {s.name} ({s.city})</span>
                        </div>
                        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <ProofStamp outcome={ev?.outcome || 'unknown'} />
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => removeMember(list.id, fid)}
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-2)] hover:text-[var(--proof-red)] disabled:opacity-40"
                          >
                            {busyAction === `remove:${list.id}:${fid}` && <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />}
                            {busyAction === `remove:${list.id}:${fid}` ? 'Removing…' : 'Remove'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      <FounderDossierModal
        row={activeRow}
        onClose={() => setActiveRow(null)}
        onGenerateDraft={quickDraftOne}
        draftBusy={Boolean(activeRow && busyAction === `modal-draft:${activeRow.founder.id}`)}
      />
    </div>
  );
}
