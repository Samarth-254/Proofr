'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Send, Clock, Loader2, X } from 'lucide-react';
import { Chip, EmptyState, SectionHeader } from './ui/ManuscriptPrimitives';

export default function FollowupsClient({ initialFollowups, founders, startups }) {
  const [items, setItems] = useState(initialFollowups);
  const [busyAction, setBusyAction] = useState(null);
  const [toast, setToast] = useState(null);

  const fMap = new Map(founders.map((f) => [f.id, f]));
  const sMap = new Map(startups.map((s) => [s.id, s]));

  async function updateItem(id, patch, actionKey = null) {
    if (actionKey) setBusyAction(actionKey);
    try {
      const res = await fetch('/api/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const d = await res.json();
      if (d.followups) setItems(d.followups);
    } finally {
      if (actionKey) setBusyAction(null);
    }
  }

  async function sendTestFollowup(item) {
    setBusyAction(`${item.id}:send`);
    setToast(null);
    try {
      const res = await fetch('/api/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: item.founderId,
          subject: item.subject,
          body: item.body,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setToast({ type: 'error', msg: d.error || 'Failed to send test follow-up.' });
      } else {
        await updateItem(item.id, { status: 'test_sent' });
        setToast({
          type: 'ok',
          msg: d.mode === 'dry-run' ? 'Dry-run follow-up rendered.' : `Sent test follow-up (${d.messageId}).`,
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="08 / FOLLOW-UP INBOX"
        title="Scheduled follow-up drafts"
        italicWord="follow-up"
        subtitle="Auto-drafted at days 3, 7, and 14 after test send. Follow-ups are never auto-sent."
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

      {items.length === 0 ? (
        <EmptyState
          title="No follow-ups queued yet."
          description="Run a test send (or dry-run) in Drafts to auto-generate day 3, 7, and 14 follow-up drafts."
          action={<Link href="/drafts" className="font-mono text-xs underline">Open Drafts →</Link>}
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const f = fMap.get(item.founderId);
            const s = f ? sMap.get(f.startupId) : null;
            return (
              <div key={item.id} className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-2.5">
                  <div>
                    <span className="font-semibold text-sm">{f?.name || item.founderId}</span>
                    <span className="text-xs text-[var(--ink-2)]"> · {s?.name || ''}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip>Day +{item.dayOffset}</Chip>
                    <Chip tone={item.status === 'due' ? 'red' : item.status === 'test_sent' ? 'verified' : 'neutral'}>
                      {item.status}
                    </Chip>
                  </div>
                </div>

                <input
                  defaultValue={item.subject}
                  onBlur={(e) => updateItem(item.id, { subject: e.target.value })}
                  className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-1.5 text-sm font-medium"
                />
                <textarea
                  rows={4}
                  defaultValue={item.body}
                  onBlur={(e) => updateItem(item.id, { body: e.target.value })}
                  className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction?.startsWith(`${item.id}:`)}
                    onClick={() => sendTestFollowup(item)}
                    className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
                  >
                    {busyAction === `${item.id}:send` ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Send className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === `${item.id}:send` ? 'Sending…' : 'Test Send'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction?.startsWith(`${item.id}:`)}
                    onClick={() => updateItem(item.id, { status: 'snoozed' }, `${item.id}:snooze`)}
                    className="inline-flex items-center gap-1 border border-[var(--rule)] px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)] disabled:opacity-50"
                  >
                    {busyAction === `${item.id}:snooze` ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === `${item.id}:snooze` ? 'Snoozing…' : 'Snooze'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction?.startsWith(`${item.id}:`)}
                    onClick={() => updateItem(item.id, { status: 'dismissed' }, `${item.id}:dismiss`)}
                    className="inline-flex items-center gap-1 border border-[var(--rule)] px-3 py-1.5 font-mono text-xs text-[var(--ink-2)] hover:border-[var(--proof-red)] hover:text-[var(--proof-red)] disabled:opacity-50"
                  >
                    {busyAction === `${item.id}:dismiss` ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <X className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    {busyAction === `${item.id}:dismiss` ? 'Dismissing…' : 'Dismiss'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
