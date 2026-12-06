'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Loader2 } from 'lucide-react';

export default function DossierActions({ founderId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function generateDraft() {
    setBusy(true);
    try {
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', founderIds: [founderId] }),
      });
      if (res.ok) router.push(`/drafts?founder=${encodeURIComponent(founderId)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={generateDraft}
      disabled={busy}
      className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />}
      {busy ? 'Drafting…' : 'Generate Footnoted Draft'}
    </button>
  );
}
