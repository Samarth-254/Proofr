'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Trash2, Check, Loader2 } from 'lucide-react';
import { Chip, SectionHeader } from './ui/ManuscriptPrimitives';

export default function SettingsClient({ initialProfile, sendMode, dbMode }) {
  const router = useRouter();
  const [tone, setTone] = useState(initialProfile?.defaultTone || 'crisp');
  const [cadence, setCadence] = useState((initialProfile?.followupCadence || [3, 7, 14]).join(', '));
  const [signature, setSignature] = useState(initialProfile?.signature || '');
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function saveDefaults(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const nums = cadence
        .split(',')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 60);
      const payload = {
        ...(initialProfile || {}),
        defaultTone: tone,
        followupCadence: nums.length ? nums.slice(0, 5) : [3, 7, 14],
        signature,
      };
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) setToast({ type: 'ok', msg: 'Outreach defaults saved.' });
      else setToast({ type: 'error', msg: 'Failed to save defaults.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetData() {
    if (!confirm('Reset your saved profile, lists, drafts, and outreach pipeline?')) return;
    setResetting(true);
    try {
      await fetch('/api/workspace', { method: 'DELETE' });
      router.push('/profile');
      router.refresh();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <SectionHeader
        eyebrow="SETTINGS"
        title="Outreach defaults & data"
        italicWord="defaults"
        subtitle="Configure default email tone, follow-up cadence, signature, and data exports."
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

      <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
          Connected Services
        </h2>
        <div className="flex flex-wrap gap-3 font-mono text-xs">
          <Chip tone={dbMode === 'neon' ? 'verified' : 'neutral'}>Database: {dbMode.toUpperCase()}</Chip>
          <Chip tone={sendMode === 'brevo' ? 'verified' : 'caution'}>
            Sending: {sendMode === 'brevo' ? 'Brevo Live (owner test address only)' : 'Dry-run Mode'}
          </Chip>
        </div>
      </section>

      <form onSubmit={saveDefaults} className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
          Outreach Defaults
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Default Tone</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 font-mono text-xs"
            >
              <option value="crisp">Crisp</option>
              <option value="warm">Warm</option>
              <option value="builder">Builder</option>
              <option value="research">Research</option>
            </select>
          </div>
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">
              Follow-up Cadence (days)
            </label>
            <input
              value={cadence}
              onChange={(e) => setCadence(e.target.value)}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>
        <div>
          <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Signature</label>
          <textarea
            rows={3}
            value={signature}
            onChange={(e) => setSignature(e.target.value)}
            className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 font-mono text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={busy || resetting}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Check className="h-3.5 w-3.5" strokeWidth={1.5} />}
          {busy ? 'Saving…' : 'Save Defaults'}
        </button>
      </form>

      <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 flex flex-wrap items-center justify-between gap-3">
        <a
          href="/api/export?format=json"
          className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3.5 py-2 font-mono text-xs hover:border-[var(--ink)]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} /> Export All Data (JSON)
        </a>
        <button
          type="button"
          disabled={resetting || busy}
          onClick={handleResetData}
          className="inline-flex items-center gap-1.5 border border-[var(--proof-red)] px-3.5 py-2 font-mono text-xs text-[var(--proof-red)] hover:bg-[var(--proof-red)] hover:text-[var(--paper)] disabled:opacity-50"
        >
          {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
          {resetting ? 'Resetting…' : 'Reset Account Data'}
        </button>
      </section>
    </div>
  );
}
