'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';

const STAMP_CONFIG = {
  confirmed: {
    label: 'CONFIRMED',
    color: 'text-[var(--verified)] border-[var(--verified)]',
    desc: 'Exact address published directly on an official company page',
  },
  likely: {
    label: 'LIKELY',
    color: 'text-[var(--verified)] border-[var(--verified)]',
    desc: 'Inferred from a published employee email pattern on an official page',
  },
  handshake_accepted: {
    label: 'HANDSHAKE',
    color: 'text-[var(--caution)] border-[var(--caution)]',
    desc: 'SMTP RCPT TO accepted (250) on a non-catch-all mail server',
  },
  catch_all_unverifiable: {
    label: 'UNVERIFIABLE',
    color: 'text-[var(--caution)] border-[var(--caution)]',
    desc: 'Catch-all MX server accepts any address; mailbox cannot be verified via SMTP',
  },
  rejected: {
    label: 'REJECTED',
    color: 'text-[var(--proof-red)] border-[var(--proof-red)]',
    desc: 'Top candidate patterns rejected by non-catch-all MX server',
  },
  unknown: {
    label: 'UNKNOWN',
    color: 'text-[var(--ink-2)] border-[var(--ink-2)]',
    desc: 'Greylisted, timed out, or probe-unreliable provider (e.g. M365)',
  },
};

export function ProofStamp({ outcome = 'unknown', size = 'sm' }) {
  const cfg = STAMP_CONFIG[outcome] || STAMP_CONFIG.unknown;
  const pad = size === 'lg' ? 'px-3 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]';
  return (
    <span
      className={`proof-stamp-anim inline-flex items-center justify-center rounded-full border-2 font-mono font-semibold uppercase tracking-wider select-none ${pad} ${cfg.color}`}
      title={cfg.desc}
    >
      {cfg.label}
    </span>
  );
}

const LADDER_RUNGS = [
  { id: 'confirmed_public', label: 'Confirmed Public', desc: 'Directly published on official page' },
  { id: 'pattern_inferred', label: 'Pattern Inferred', desc: 'Domain pattern from official employee email' },
  { id: 'smtp_accepted_non_catchall', label: 'SMTP Handshake', desc: 'RCPT accepted on non-catch-all MX' },
  { id: 'api_verified', label: 'API Verified', desc: 'Cross-checked via external verifier' },
  { id: 'guess', label: 'Pattern Guess', desc: 'Catch-all, greylisted, or unverified pattern' },
];

export function EvidenceLadder({ activeLevel = 'guess' }) {
  const activeIdx = LADDER_RUNGS.findIndex((r) => r.id === activeLevel);
  return (
    <ol className="space-y-2 border-l border-[var(--rule)] pl-4" aria-label="Email evidence ladder">
      {LADDER_RUNGS.map((rung, idx) => {
        const isActive = rung.id === activeLevel;
        const isHigher = activeIdx >= 0 && idx >= activeIdx;
        return (
          <li key={rung.id} className="relative">
            <span
              className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border ${
                isActive
                  ? 'border-[var(--proof-red)] bg-[var(--proof-red)]'
                  : isHigher
                    ? 'border-[var(--ink)] bg-[var(--paper)]'
                    : 'border-[var(--rule)] bg-[var(--paper-2)]'
              }`}
            />
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`font-mono text-xs ${
                  isActive ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-2)]'
                }`}
              >
                {rung.label}
              </span>
              {isActive && (
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--proof-red)]">
                  Current
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ink-2)]">{rung.desc}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function FootnoteMarker({ number, children, onClick, active = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`fn-highlight inline cursor-pointer text-left transition-colors ${
        active ? 'ring-1 ring-[var(--proof-red)]' : ''
      }`}
    >
      <span>{children}</span>
      <sup className="ml-0.5 font-mono text-[10px] font-semibold text-[var(--proof-red)]">
        [{number}]
      </sup>
    </button>
  );
}

export function MarginNote({ number, label, text, sourceUrl, active = false }) {
  return (
    <div
      className={`border-l-2 bg-[var(--paper-2)]/60 p-3 text-xs transition-colors ${
        active ? 'border-[var(--proof-red)] bg-[var(--paper-2)]' : 'border-[var(--rule)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-2)]">
        <span>
          <span className="text-[var(--proof-red)] font-semibold">[{number}]</span> {label}
        </span>
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[var(--ink)] underline decoration-[var(--rule)] hover:text-[var(--proof-red)]"
          >
            Source <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
          </a>
        )}
      </div>
      <p className="mt-1 text-[var(--ink)] leading-relaxed">{text}</p>
    </div>
  );
}

export function Chip({ children, tone = 'neutral' }) {
  const styles = {
    neutral: 'border-[var(--rule)] bg-[var(--paper-2)] text-[var(--ink-2)]',
    verified: 'border-[var(--verified)]/40 bg-[var(--verified)]/10 text-[var(--verified)]',
    red: 'border-[var(--proof-red)]/40 bg-[var(--proof-red)]/10 text-[var(--proof-red)]',
    caution: 'border-[var(--caution)]/40 bg-[var(--caution)]/10 text-[var(--caution)]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[11px] ${
        styles[tone] || styles.neutral
      }`}
    >
      {children}
    </span>
  );
}

export function EmptyState({ title = 'Nothing on file yet.', description, action }) {
  return (
    <div className="border border-dashed border-[var(--rule)] bg-[var(--paper-2)]/40 p-8 text-center">
      <p className="font-serif text-xl text-[var(--ink)]">{title}</p>
      {description && <p className="mt-1 text-sm text-[var(--ink-2)]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionHeader({ eyebrow, title, italicWord, subtitle, right }) {
  const parts = italicWord && title.includes(italicWord) ? title.split(italicWord) : [title];
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--rule)] pb-4">
      <div>
        {eyebrow && (
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 font-serif text-3xl leading-tight text-[var(--ink)] sm:text-4xl">
          {parts.length === 2 ? (
            <>
              {parts[0]}
              <em className="italic text-[var(--proof-red)]">{italicWord}</em>
              {parts[1]}
            </>
          ) : (
            title
          )}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-[var(--ink-2)]">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </header>
  );
}
