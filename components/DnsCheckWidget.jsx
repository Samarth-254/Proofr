'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';

export default function DnsCheckWidget() {
  const [domain, setDomain] = useState('razorpay.com');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function runCheck(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dns-check?domain=${encodeURIComponent(domain)}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || 'DNS check failed');
      else setResult(data);
    } catch {
      setError('Network error while checking DNS.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="border border-[var(--rule)] bg-[var(--paper-2)]/50 p-5">
      <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
        LIVE READ-ONLY DNS CHECK
      </p>
      <form onSubmit={runCheck} className="mt-3 flex flex-wrap gap-2">
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="e.g. razorpay.com"
          className="flex-1 min-w-[200px] border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 font-mono text-xs"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />}
          {loading ? 'Checking…' : 'Check MX / SPF / DMARC'}
        </button>
      </form>
      {error && <p className="mt-2 font-mono text-xs text-[var(--proof-red)]">{error}</p>}
      {result && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[var(--rule)] pt-3 font-mono text-xs">
          <div>
            <span className="text-[var(--ink-2)] block text-[10px]">PROVIDER</span>
            <span className="font-semibold">{result.mxProvider}</span>
          </div>
          <div>
            <span className="text-[var(--ink-2)] block text-[10px]">MX VALID</span>
            <span className={result.hasMx ? 'text-[var(--verified)]' : 'text-[var(--proof-red)]'}>
              {result.hasMx ? 'true' : 'false'}
            </span>
          </div>
          <div>
            <span className="text-[var(--ink-2)] block text-[10px]">SPF</span>
            <span>{result.hasSpf ? 'present' : 'missing'}</span>
          </div>
          <div>
            <span className="text-[var(--ink-2)] block text-[10px]">DMARC</span>
            <span>{result.hasDmarc ? 'present' : 'missing'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
