'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Eye, Loader2, Pencil, RefreshCw, Send, Sparkles, Clock } from 'lucide-react';
import { lintDraft, stripFootnotes, TONES } from '@/lib/services/composer';
import { Chip, EmptyState, FootnoteMarker, MarginNote, ProofStamp, SectionHeader } from './ui/ManuscriptPrimitives';

function AnnotatedBody({ body, activeNote, onSelectNote }) {
  const lines = String(body || '').split('\n');
  return (
    <div className="border border-[var(--rule)] bg-[var(--paper)] p-4 text-sm leading-relaxed space-y-2.5 min-h-[210px]">
      {lines.map((line, lIdx) => {
        if (!line.trim()) return <div key={lIdx} className="h-1" />;
        const parts = line.split(/(\[\d+\])/g);
        return (
          <p key={lIdx}>
            {parts.map((part, pIdx) => {
              const m = part.match(/^\[(\d+)\]$/);
              if (m) {
                const num = Number(m[1]);
                return (
                  <FootnoteMarker
                    key={pIdx}
                    number={num}
                    active={activeNote === num}
                    onClick={() => onSelectNote(num)}
                  >
                    receipt
                  </FootnoteMarker>
                );
              }
              return <span key={pIdx}>{part}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function DraftsClient({
  initialDrafts,
  founders,
  startups,
  evidenceMap,
  profile,
  sendMode,
  initialFounderId,
}) {
  const [drafts, setDrafts] = useState(initialDrafts);
  const fMap = useMemo(() => new Map(founders.map((f) => [f.id, f])), [founders]);
  const sMap = useMemo(() => new Map(startups.map((s) => [s.id, s])), [startups]);
  const legacyFMap = useMemo(() => {
    const m = new Map();
    const slug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    for (const f of founders) {
      const s = sMap.get(f.startupId);
      if (s) m.set(`${slug(s.name)}-${slug(f.name)}`, f);
    }
    return m;
  }, [founders, sMap]);

  const resolveFounder = (id) => fMap.get(id) || legacyFMap.get(id) || null;

  const [selectedId, setSelectedId] = useState(() => {
    if (initialFounderId) {
      const resolved = resolveFounder(initialFounderId)?.id || initialFounderId;
      const match = initialDrafts.find((d) => d.founderId === resolved || d.founderId === initialFounderId);
      if (match) return match.id;
    }
    return initialDrafts[0]?.id || null;
  });
  const [activeNote, setActiveNote] = useState(1);
  const [editMode, setEditMode] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [sendResult, setSendResult] = useState(null);
  const [toast, setToast] = useState(null);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === selectedId) || drafts[0] || null,
    [drafts, selectedId]
  );

  const activeFounder = activeDraft ? resolveFounder(activeDraft.founderId) : null;
  const activeStartup = activeFounder ? sMap.get(activeFounder.startupId) : null;
  const activeEvidence = activeFounder ? evidenceMap[activeFounder.id] : null;

  const lint = useMemo(() => {
    if (!activeDraft) return null;
    return lintDraft(activeDraft);
  }, [activeDraft]);

  async function generateTopFive() {
    setBusyAction('top5');
    setToast(null);
    try {
      const topIds = founders.slice(0, 5).map((f) => f.id);
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: topIds }),
      });
      const d = await res.json();
      if (res.ok) {
        setDrafts(d.drafts);
        setSelectedId(d.drafts[0]?.id || null);
        setToast({ type: 'ok', msg: `Generated ${d.created.length} footnoted drafts.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  function updateActiveLocal(patch) {
    if (!activeDraft) return;
    setDrafts((prev) =>
      prev.map((d) => (d.id === activeDraft.id ? { ...d, ...patch } : d))
    );
  }

  async function regenerateTone(tone, mode = 'tone') {
    if (!activeDraft || !activeFounder) return;
    setBusyAction(`${mode}:${tone}`);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          founderIds: [activeFounder.id],
          tone,
        }),
      });
      const d = await res.json();
      if (res.ok && d.created?.[0]) {
        const nextDraft = d.created[0];
        setDrafts((prev) =>
          prev.map((item) => (item.id === activeDraft.id ? nextDraft : item))
        );
        setSelectedId(nextDraft.id);
        setToast({ type: 'ok', msg: `Drafted in ${tone} tone.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function saveDraft(statusOverride) {
    if (!activeDraft) return;
    setBusyAction(statusOverride || 'save');
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          id: activeDraft.id,
          founderId: activeDraft.founderId,
          tone: activeDraft.tone,
          subject: activeDraft.subject,
          body: activeDraft.body,
          footnotes: activeDraft.footnotes,
          status: statusOverride || activeDraft.status,
        }),
      });
      const d = await res.json();
      if (res.ok) {
        setDrafts(d.drafts);
        setToast({ type: 'ok', msg: statusOverride === 'approved' ? 'Draft approved.' : statusOverride === 'scheduled_sim' ? 'Simulated send scheduled.' : 'Draft saved.' });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTestSend() {
    if (!activeDraft) return;
    setBusyAction('send');
    setSendResult(null);
    setToast(null);
    try {
      const res = await fetch('/api/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId: activeDraft.id,
          founderId: activeDraft.founderId,
          subject: activeDraft.subject,
          body: activeDraft.body,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', msg: d.error || 'Test send failed.' });
      } else {
        setSendResult(d);
        updateActiveLocal({ status: 'test_sent' });
        setToast({
          type: 'ok',
          msg:
            d.mode === 'dry-run'
              ? 'Dry-run rendered (Brevo env not set). Day 3/7/14 follow-up drafts queued.'
              : `Sent test email to owner (${d.recipientMasked}). Message ID: ${d.messageId}`,
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="06 / REVIEW STUDIO"
        title="Footnoted drafts & test send"
        italicWord="Footnoted"
        subtitle={`Sending mode: ${sendMode === 'brevo' ? 'Brevo Live (owner TEST_RECIPIENT_EMAIL only)' : 'Dry-run mode (renders exact payload; never emails founders)'}`}
        right={
          <button
            type="button"
            onClick={generateTopFive}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
          >
            {busyAction === 'top5' ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />}
            {busyAction === 'top5' ? 'Generating…' : 'Bulk Generate (Top 5)'}
          </button>
        }
      />

      {toast && (
        <div
          className={`border px-4 py-2.5 font-mono text-xs ${
            toast.type === 'error'
              ? 'border-[var(--proof-red)] bg-[var(--proof-red)]/10 text-[var(--proof-red)]'
              : 'border-[var(--verified)] bg-[var(--verified)]/10 text-[var(--verified)]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {drafts.length === 0 ? (
        <EmptyState
          title="No drafts in your studio yet."
          description="Select founders in Discover or click Bulk Generate (Top 5) above."
          action={
            <Link href="/discover" className="font-mono text-xs underline">
              Select founders in Discover →
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 border border-[var(--rule)] bg-[var(--paper)] min-h-[540px]">
          {/* Pane 1: Draft Queue List */}
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--rule)] bg-[var(--paper-2)]/40 overflow-y-auto max-h-[620px]">
            <div className="border-b border-[var(--rule)] px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
              QUEUE ({drafts.length})
            </div>
            <ul className="divide-y divide-[var(--rule)]">
              {drafts.map((d) => {
                const f = resolveFounder(d.founderId);
                const s = f ? sMap.get(f.startupId) : null;
                const active = d.id === activeDraft?.id;
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(d.id);
                        setSendResult(null);
                      }}
                      className={`w-full text-left px-3 py-2.5 transition-colors ${
                        active ? 'bg-[var(--paper)] border-l-2 border-[var(--proof-red)]' : 'hover:bg-[var(--paper)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-[var(--ink)] truncate">
                          {f?.name || d.founderId}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-[var(--ink-2)]">
                          {d.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--ink-2)] truncate">
                        {s?.name || ''} · {d.tone}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Pane 2: Draft Editor & Linter */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4">
            {activeDraft && activeFounder && activeStartup && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
                  <div>
                    <Link href={`/dossier/${activeFounder.id}`} className="font-serif text-2xl underline decoration-[var(--rule)]">
                      {activeFounder.name}
                    </Link>
                    <p className="font-mono text-[11px] text-[var(--ink-2)]">
                      {activeStartup.name} · {activeEvidence?.maskedEmail || `—@${activeStartup.domain}`}
                    </p>
                  </div>
                  <ProofStamp outcome={activeEvidence?.outcome || 'unknown'} />
                </div>

                {(activeDraft.channelMode === 'fallback_channel' ||
                  activeEvidence?.tier === 'T4_pattern_from_1' ||
                  activeEvidence?.tier === 'T5_prior_guess') && (
                  <div className="border border-[var(--caution)]/50 bg-[var(--caution)]/10 px-3 py-2 text-xs text-[var(--ink)] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Routed via fallback channel (~60w):</strong>{' '}
                      {activeEvidence?.fallbackChannel?.label || 'Public company channel'} (mailbox unverified).
                    </span>
                    {activeEvidence?.fallbackChannel?.sourceUrl && (
                      <a
                        href={activeEvidence.fallbackChannel.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[10px] underline text-[var(--proof-red)]"
                      >
                        Open Channel ↗
                      </a>
                    )}
                  </div>
                )}

                {/* Tone Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase text-[var(--ink-2)] mr-1">Tone:</span>
                  {TONES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => regenerateTone(t, 'tone')}
                      className={`inline-flex items-center gap-1 border px-2.5 py-1 font-mono text-[11px] capitalize disabled:opacity-50 ${
                        activeDraft.tone === t
                          ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                          : 'border-[var(--rule)] bg-[var(--paper-2)] text-[var(--ink-2)] hover:border-[var(--ink)]'
                      }`}
                    >
                      {busyAction === `tone:${t}` && <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />}
                      {t}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => regenerateTone(activeDraft.tone, 'reset')}
                    className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-2)] hover:text-[var(--ink)] disabled:opacity-50"
                  >
                    {busyAction?.startsWith('reset:') ? <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} /> : <RefreshCw className="h-3 w-3" strokeWidth={1.5} />}
                    {busyAction?.startsWith('reset:') ? 'Resetting…' : 'Reset'}
                  </button>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[var(--ink-2)] mb-1">
                    Subject
                  </label>
                  <input
                    value={activeDraft.subject}
                    onChange={(e) => updateActiveLocal({ subject: e.target.value })}
                    className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-1.5 text-sm font-medium"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-mono text-[10px] uppercase text-[var(--ink-2)]">
                      Body (markers [1], [2] stripped automatically on send)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditMode((v) => !v)}
                        className="inline-flex items-center gap-1 font-mono text-[10px] underline text-[var(--ink-2)] hover:text-[var(--ink)]"
                      >
                        {editMode ? <Eye className="h-3 w-3" strokeWidth={1.5} /> : <Pencil className="h-3 w-3" strokeWidth={1.5} />}
                        {editMode ? 'Proofread View' : 'Edit Text'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(stripFootnotes(activeDraft.body));
                          setToast({ type: 'ok', msg: 'Copied clean email body (footnotes stripped).' });
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[10px] underline text-[var(--ink-2)] hover:text-[var(--ink)]"
                      >
                        <Copy className="h-3 w-3" strokeWidth={1.5} /> Copy Clean
                      </button>
                    </div>
                  </div>
                  {editMode ? (
                    <textarea
                      rows={9}
                      value={activeDraft.body}
                      onChange={(e) => updateActiveLocal({ body: e.target.value })}
                      className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm leading-relaxed"
                    />
                  ) : (
                    <AnnotatedBody
                      body={activeDraft.body}
                      activeNote={activeNote}
                      onSelectNote={(n) => setActiveNote(n)}
                    />
                  )}
                </div>

                {/* Live Quality Linter */}
                {lint && (
                  <div className="border border-[var(--rule)] bg-[var(--paper-2)]/40 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                      <span>Quality Linter</span>
                      <span className={lint.ok ? 'text-[var(--verified)]' : 'text-[var(--caution)]'}>
                        {lint.ok ? 'ALL CHECKS PASS' : 'NEEDS REVIEW'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                      {lint.checks.map((c) => (
                        <div key={c.id} className={c.pass ? 'text-[var(--verified)]' : 'text-[var(--proof-red)]'}>
                          {c.pass ? '✓' : '✕'} {c.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => saveDraft('approved')}
                    className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-2 font-mono text-xs hover:border-[var(--ink)] disabled:opacity-50"
                  >
                    {busyAction === 'approved' ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Check className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === 'approved' ? 'Approving…' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={handleTestSend}
                    className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
                  >
                    {busyAction === 'send' ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Send className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === 'send' ? 'Sending…' : sendMode === 'brevo' ? 'Send Test to Owner' : 'Dry-Run Test Send'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => saveDraft('scheduled_sim')}
                    className="inline-flex items-center gap-1 border border-[var(--rule)] px-2.5 py-2 font-mono text-[11px] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-50"
                    title="Simulated scheduling only; Footnote never auto-sends to founders"
                  >
                    {busyAction === 'scheduled_sim' ? <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} /> : <Clock className="h-3 w-3" strokeWidth={1.5} />}
                    {busyAction === 'scheduled_sim' ? 'Scheduling…' : 'Schedule send (simulated)'}
                  </button>
                </div>

                {sendResult && (
                  <div className="border border-[var(--ink)] bg-[var(--paper-2)] p-3 font-mono text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase">
                        {sendResult.mode === 'dry-run' ? 'DRY-RUN PAYLOAD PREVIEW' : 'BREVO TEST SENT'}
                      </span>
                      <Chip tone="verified">{sendResult.messageId}</Chip>
                    </div>
                    <div>To (owner only): {sendResult.recipientMasked}</div>
                    <div>Subject: {sendResult.subject}</div>
                    <pre className="whitespace-pre-wrap border-t border-[var(--rule)] pt-2 text-[11px] text-[var(--ink-2)]">
                      {stripFootnotes(sendResult.body)}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Pane 3: Margin Notes (Source Receipts) */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[var(--rule)] bg-[var(--paper-2)]/30 p-4 space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              MARGIN NOTES ({activeDraft?.footnotes?.length || 0} RECEIPTS)
            </p>
            {(activeDraft?.footnotes || []).length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">No footnotes attached to this draft.</p>
            ) : (
              activeDraft.footnotes.map((fn) => (
                <div key={fn.id} onClick={() => setActiveNote(fn.id)} className="cursor-pointer">
                  <MarginNote
                    number={fn.id}
                    label={fn.label}
                    text={fn.text}
                    sourceUrl={fn.sourceUrl}
                    active={activeNote === fn.id}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
