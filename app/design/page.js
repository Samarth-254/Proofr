import AppShell from '@/components/AppShell';
import {
  ProofStamp,
  EvidenceLadder,
  FootnoteMarker,
  MarginNote,
  Chip,
  EmptyState,
  SectionHeader,
} from '@/components/ui/ManuscriptPrimitives';

export default function DesignPage() {
  return (
    <AppShell workspaceCode="FN-DESIGN" dbMode="local">
      <SectionHeader
        eyebrow="DESIGN SYSTEM / THE ANNOTATED MANUSCRIPT"
        title="Component specimen"
        italicWord="specimen"
        subtitle="Warm paper, ink type, red proof marks, highlighter on every grounded fact."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <section className="space-y-4 border border-[var(--rule)] p-5 bg-[var(--paper)]">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Proof Stamps
          </h2>
          <div className="flex flex-wrap gap-3">
            <ProofStamp outcome="confirmed" />
            <ProofStamp outcome="likely" />
            <ProofStamp outcome="handshake_accepted" />
            <ProofStamp outcome="catch_all_unverifiable" />
            <ProofStamp outcome="rejected" />
            <ProofStamp outcome="unknown" />
          </div>

          <h2 className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Chips
          </h2>
          <div className="flex flex-wrap gap-2">
            <Chip>Bengaluru</Chip>
            <Chip tone="verified">Entry-level friendly</Chip>
            <Chip tone="red">AI / Voice</Chip>
            <Chip tone="caution">Catch-all MX</Chip>
          </div>

          <h2 className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Footnotes & Margin Notes
          </h2>
          <p className="text-sm leading-relaxed">
            Saw your{' '}
            <FootnoteMarker number={1} active>
              Voice API launch on Y Combinator
            </FootnoteMarker>{' '}
            and noticed you previously scaled{' '}
            <FootnoteMarker number={2}>Zomato & BrowserStack</FootnoteMarker>.
          </p>
          <div className="space-y-2">
            <MarginNote
              number={1}
              label="PUBLIC HOOK"
              text="Bolna AI launched Voice API infrastructure for India (2025)."
              sourceUrl="https://www.ycombinator.com/companies/bolna-ai"
              active
            />
            <MarginNote
              number={2}
              label="PAST COMPANIES"
              text="Prateek Sachan previously worked at Zomato, Tata 1mg, BrowserStack, and Atlassian."
              sourceUrl="https://www.ycombinator.com/companies/bolna-ai"
            />
          </div>
        </section>

        <section className="space-y-6 border border-[var(--rule)] p-5 bg-[var(--paper)]">
          <div>
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Evidence Ladder
            </h2>
            <EvidenceLadder activeLevel="smtp_accepted_non_catchall" />
          </div>

          <div>
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Empty State
            </h2>
            <EmptyState
              title="Nothing on file yet."
              description="Upload a CV or load the demo persona to score founders against your background."
            />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
