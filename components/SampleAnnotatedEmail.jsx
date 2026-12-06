'use client';

import React, { useState } from 'react';
import { FootnoteMarker, MarginNote, ProofStamp } from './ui/ManuscriptPrimitives';

const SAMPLE_NOTES = [
  {
    id: 1,
    label: 'PUBLIC HOOK (2025-11-18)',
    text: 'Bolna AI launched Voice API v2 for Indian vernacular speech pipelines on Y Combinator.',
    sourceUrl: 'https://www.ycombinator.com/companies/bolna-ai',
  },
  {
    id: 2,
    label: 'PAST COMPANIES',
    text: 'Prateek Sachan previously built and scaled engineering systems at Zomato, Tata 1mg, BrowserStack, and Atlassian.',
    sourceUrl: 'https://www.ycombinator.com/companies/bolna-ai',
  },
  {
    id: 3,
    label: 'HIRING SIGNAL',
    text: 'Active engineering role listed on official company profile (Python, FastAPI, WebSockets).',
    sourceUrl: 'https://www.ycombinator.com/companies/bolna-ai',
  },
];

export default function SampleAnnotatedEmail() {
  const [activeId, setActiveId] = useState(1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 border border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-6">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
          <div className="font-mono text-xs text-[var(--ink-2)]">
            TO: <span className="text-[var(--ink)]">p***@bolna.ai</span> · Prateek Sachan, Co-Founder
          </div>
          <ProofStamp outcome="likely" />
        </div>

        <div className="font-mono text-xs text-[var(--ink-2)]">
          SUBJECT: <span className="text-[var(--ink)] font-semibold">Bolna AI × Aarav Mehta (proof of work)</span>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-[var(--ink)] font-sans">
          <p>Hi Prateek,</p>
          <p>
            Saw Bolna AI&apos;s{' '}
            <FootnoteMarker number={1} active={activeId === 1} onClick={() => setActiveId(1)}>
              Voice API v2 launch on Y Combinator
            </FootnoteMarker>{' '}
            and noticed you previously scaled{' '}
            <FootnoteMarker number={2} active={activeId === 2} onClick={() => setActiveId(2)}>
              Zomato &amp; BrowserStack
            </FootnoteMarker>
            . Noticed your team is hiring for{' '}
            <FootnoteMarker number={3} active={activeId === 3} onClick={() => setActiveId(3)}>
              Python &amp; real-time WebSocket systems
            </FootnoteMarker>
            .
          </p>
          <p>
            Quick proof of work: Built a real-time voice-to-SQL assistant using FastAPI and
            streaming WebSockets (&lt;350ms TTFT) and interned at Razorpay reducing webhook p95
            latency by 34%.
          </p>
          <p>
            Open to a 10-minute chat this week on an SWE Intern / New Grad role at Bolna AI?
          </p>
          <p className="text-[var(--ink-2)]">
            Best,
            <br />
            Aarav Mehta — B.Tech CS, NSUT Delhi (2026)
          </p>
        </div>

        <p className="pt-2 border-t border-[var(--rule)] font-mono text-[11px] text-[var(--ink-2)]">
          Click any highlighted phrase to inspect its source receipt →
        </p>
      </div>

      <div className="lg:col-span-5 space-y-2.5 border-t lg:border-t-0 lg:border-l border-[var(--rule)] pt-4 lg:pt-0 lg:pl-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
          MARGIN NOTES (SOURCE RECEIPTS)
        </p>
        {SAMPLE_NOTES.map((n) => (
          <div key={n.id} onClick={() => setActiveId(n.id)} className="cursor-pointer">
            <MarginNote
              number={n.id}
              label={n.label}
              text={n.text}
              sourceUrl={n.sourceUrl}
              active={activeId === n.id}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
