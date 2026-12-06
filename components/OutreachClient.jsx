'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { EmptyState, SectionHeader } from './ui/ManuscriptPrimitives';

const STAGES = ['Drafted', 'Test sent', 'Contacted', 'Replied', 'Chat booked', 'Closed'];

export default function OutreachClient({ initialPipeline, founders, startups }) {
  const [pipeline, setPipeline] = useState(initialPipeline);
  const [view, setView] = useState('board');
  const [busyId, setBusyId] = useState(null);

  const fMap = new Map(founders.map((f) => [f.id, f]));
  const sMap = new Map(startups.map((s) => [s.id, s]));

  async function updateStage(founderId, stage) {
    setBusyId(founderId);
    try {
      const res = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ founderId, stage }),
      });
      const d = await res.json();
      if (d.pipeline) setPipeline(d.pipeline);
    } finally {
      setBusyId(null);
    }
  }

  async function updateNotes(founderId, notes) {
    const res = await fetch('/api/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ founderId, notes }),
    });
    const d = await res.json();
    if (d.pipeline) setPipeline(d.pipeline);
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="07 / OUTREACH PIPELINE"
        title="Track every conversation"
        italicWord="conversation"
        subtitle="Move founders across stages, record notes, and inspect transition history."
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView(view === 'board' ? 'table' : 'board')}
              className="border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)]"
            >
              View: {view === 'board' ? 'Board' : 'Table'}
            </button>
            <a
              href="/api/export?format=csv"
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} /> Export CSV
            </a>
          </div>
        }
      />

      {pipeline.length === 0 ? (
        <EmptyState
          title="No outreach records yet."
          description="Generate a draft in Discover or Drafts to start tracking a founder in your pipeline."
          action={
            <Link href="/discover" className="font-mono text-xs underline">
              Go to Discover →
            </Link>
          }
        />
      ) : view === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {STAGES.map((stage) => {
            const items = pipeline.filter((p) => p.stage === stage);
            return (
              <div key={stage} className="border border-[var(--rule)] bg-[var(--paper-2)]/40 p-3 space-y-2.5 min-h-[260px]">
                <div className="flex items-center justify-between border-b border-[var(--rule)] pb-2 font-mono text-[11px] uppercase">
                  <span className="font-semibold">{stage}</span>
                  <span className="text-[var(--ink-2)]">{items.length}</span>
                </div>
                {items.map((p) => {
                  const f = fMap.get(p.founderId);
                  const s = f ? sMap.get(f.startupId) : null;
                  if (!f || !s) return null;
                  return (
                    <div key={p.founderId} className="border border-[var(--rule)] bg-[var(--paper)] p-2.5 space-y-2 text-xs">
                      <div>
                        <Link href={`/dossier/${f.id}`} className="font-semibold underline decoration-[var(--rule)]">
                          {f.name}
                        </Link>
                        <p className="text-[11px] text-[var(--ink-2)]">{s.name}</p>
                      </div>
                      <select
                        disabled={busyId === p.founderId}
                        value={p.stage}
                        onChange={(e) => updateStage(p.founderId, e.target.value)}
                        className="w-full border border-[var(--rule)] bg-[var(--paper-2)] px-1.5 py-1 font-mono text-[10px]"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <input
                        defaultValue={p.notes || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (p.notes || '')) updateNotes(p.founderId, e.target.value);
                        }}
                        placeholder="Add note…"
                        className="w-full border border-[var(--rule)] bg-[var(--paper)] px-2 py-1 text-[11px]"
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto border border-[var(--rule)] bg-[var(--paper)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--rule)] bg-[var(--paper-2)]/60 font-mono text-[10px] uppercase text-[var(--ink-2)]">
                <th className="p-3">Founder</th>
                <th className="p-3">Company</th>
                <th className="p-3">Stage</th>
                <th className="p-3">Notes</th>
                <th className="p-3">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {pipeline.map((p) => {
                const f = fMap.get(p.founderId);
                const s = f ? sMap.get(f.startupId) : null;
                if (!f || !s) return null;
                return (
                  <tr key={p.founderId}>
                    <td className="p-3 font-semibold">
                      <Link href={`/dossier/${f.id}`} className="underline decoration-[var(--rule)]">{f.name}</Link>
                    </td>
                    <td className="p-3">{s.name}</td>
                    <td className="p-3">
                      <select
                        value={p.stage}
                        onChange={(e) => updateStage(p.founderId, e.target.value)}
                        className="border border-[var(--rule)] bg-[var(--paper)] px-2 py-1 font-mono text-xs"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <input
                        defaultValue={p.notes || ''}
                        onBlur={(e) => updateNotes(p.founderId, e.target.value)}
                        className="w-full border border-[var(--rule)] bg-[var(--paper)] px-2 py-1"
                      />
                    </td>
                    <td className="p-3 font-mono text-[10px] text-[var(--ink-2)]">
                      {(p.history || []).map((h) => h.to).join(' → ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
