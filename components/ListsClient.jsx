'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Plus, Trash2, Download } from 'lucide-react';
import { EmptyState, ProofStamp, SectionHeader } from './ui/ManuscriptPrimitives';

export default function ListsClient({ initialLists, founders, startups, evidenceMap }) {
  const router = useRouter();
  const [lists, setLists] = useState(initialLists);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const fMap = new Map(founders.map((f) => [f.id, f]));
  const sMap = new Map(startups.map((s) => [s.id, s]));

  async function createList(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', name: newName.trim() }),
      });
      const d = await res.json();
      if (d.list) {
        setLists((prev) => [...prev, d.list]);
        setNewName('');
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteList(listId) {
    const res = await fetch('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', listId }),
    });
    const d = await res.json();
    if (d.lists) setLists(d.lists);
  }

  async function removeMember(listId, founderId) {
    const res = await fetch('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'remove', listId, founderId }),
    });
    const d = await res.json();
    if (d.lists) setLists(d.lists);
  }

  async function generateForList(founderIds) {
    if (founderIds.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: founderIds.slice(0, 20) }),
      });
      if (res.ok) router.push('/drafts');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="05 / TARGET LISTS"
        title="Curated founder lists"
        italicWord="lists"
        subtitle="Group shortlisted founders by thesis, city, or hiring status."
        right={
          <a
            href="/api/export?format=json"
            className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} /> Export JSON
          </a>
        }
      />

      <form onSubmit={createList} className="flex flex-wrap gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New list name (e.g. AI, Bengaluru, entry-level)…"
          className="flex-1 min-w-[240px] border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} /> Create List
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
                    disabled={busy || list.founderIds.length === 0}
                    onClick={() => generateForList(list.founderIds)}
                    className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-xs text-[var(--paper)] disabled:opacity-40"
                  >
                    <FileText className="h-3.5 w-3.5" strokeWidth={1.5} /> Draft All
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteList(list.id)}
                    className="border border-[var(--rule)] p-1.5 text-[var(--ink-2)] hover:text-[var(--proof-red)]"
                    aria-label="Delete list"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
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
                      <li key={fid} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div>
                          <Link href={`/dossier/${f.id}`} className="font-semibold underline decoration-[var(--rule)]">
                            {f.name}
                          </Link>{' '}
                          <span className="text-[var(--ink-2)]">· {s.name} ({s.city})</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <ProofStamp outcome={ev?.outcome || 'unknown'} />
                          <button
                            type="button"
                            onClick={() => removeMember(list.id, fid)}
                            className="font-mono text-[11px] text-[var(--ink-2)] hover:text-[var(--proof-red)]"
                          >
                            Remove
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
    </div>
  );
}
