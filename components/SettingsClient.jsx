'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Trash2, KeyRound, Check } from 'lucide-react';
import { Chip, SectionHeader } from './ui/ManuscriptPrimitives';

export default function SettingsClient({ workspaceCode, initialProfile, sendMode, dbMode }) {
  const router = useRouter();
  const [tone, setTone] = useState(initialProfile?.defaultTone || 'crisp');
  const [cadence, setCadence] = useState((initialProfile?.followupCadence || [3, 7, 14]).join(', '));
  const [signature, setSignature] = useState(initialProfile?.signature || '');
  const [resumeCode, setResumeCode] = useState('');
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);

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
      if (res.ok) setToast({ type: 'ok', msg: 'Defaults saved.' });
      else setToast({ type: 'error', msg: 'Failed to save defaults.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleResume(e) {
    e.preventDefault();
    setBusy(true);
    setToast(null);
    try {
      const res = await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: resumeCode.trim().toUpperCase() }),
      });
      const d = await res.json();
      if (!res.ok) setToast({ type: 'error', msg: d.error || 'Code not found.' });
      else {
        setToast({ type: 'ok', msg: `Resumed workspace ${d.workspace.code}.` });
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this anonymous workspace and all saved lists/drafts/pipeline?')) return;
    await fetch('/api/workspace', { method: 'DELETE' });
    router.push('/');
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <SectionHeader
        eyebrow="11 / WORKSPACE SETTINGS"
        title="Workspace & sending config"
        italicWord="config"
        subtitle="Manage your anonymous workspace code, default cadence, and data exports."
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
          Connection &amp; Identity Status
        </h2>
        <div className="flex flex-wrap gap-3 font-mono text-xs">
          <Chip>Workspace Code: {workspaceCode}</Chip>
          <Chip tone={dbMode === 'neon' ? 'verified' : 'neutral'}>DB: {dbMode.toUpperCase()}</Chip>
          <Chip tone={sendMode === 'brevo' ? 'verified' : 'caution'}>
            Sending: {sendMode === 'brevo' ? 'Brevo Live (owner only)' : 'Dry-run Mode'}
          </Chip>
        </div>

        <form onSubmit={handleResume} className="pt-2 flex flex-wrap gap-2">
          <input
            value={resumeCode}
            onChange={(e) => setResumeCode(e.target.value)}
            placeholder="Resume another workspace (FN-XXXX-XXXX)"
            className="flex-1 min-w-[220px] border border-[var(--rule)] bg-[var(--paper)] px-3 py-1.5 font-mono text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)]"
          >
            <KeyRound className="h-3.5 w-3.5" strokeWidth={1.5} /> Switch Workspace
          </button>
        </form>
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
          disabled={busy}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> Save Defaults
        </button>
      </form>

      <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 flex flex-wrap items-center justify-between gap-3">
        <a
          href="/api/export?format=json"
          className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3.5 py-2 font-mono text-xs hover:border-[var(--ink)]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} /> Export All Workspace Data (JSON)
        </a>
        <button
          type="button"
          onClick={handleDelete}
          className="inline-flex items-center gap-1.5 border border-[var(--proof-red)] px-3.5 py-2 font-mono text-xs text-[var(--proof-red)] hover:bg-[var(--proof-red)] hover:text-[var(--paper)]"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} /> Delete Workspace
        </button>
      </section>
    </div>
  );
}
