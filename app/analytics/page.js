import AppShell from '@/components/AppShell';
import { EmptyState, SectionHeader } from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

function SvgBarChart({ items, accent = 'var(--ink)' }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const rowH = 26;
  const height = items.length * rowH + 8;
  return (
    <svg viewBox={`0 0 420 ${height}`} className="w-full h-auto" role="img" aria-label="Bar chart">
      {items.map((item, idx) => {
        const y = idx * rowH + 4;
        const barW = Math.max(2, Math.round((item.value / max) * 230));
        return (
          <g key={item.label}>
            <text x="0" y={y + 15} className="fill-[var(--ink-2)] font-mono text-[10px]">
              {item.label.slice(0, 18)}
            </text>
            <rect x="130" y={y + 4} width="230" height="14" fill="var(--paper-2)" />
            <rect x="130" y={y + 4} width={barW} height="14" fill={item.color || accent} />
            <text x="368" y={y + 15} className="fill-[var(--ink)] font-mono text-[10px] font-semibold">
              {item.value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default async function AnalyticsPage() {
  const ctx = await getPageContext();
  const [startups, evidenceMap, pipeline, drafts] = await Promise.all([
    ctx.repo.getStartups(),
    ctx.repo.getEmailEvidenceMap(),
    ctx.workspace ? ctx.repo.getPipeline(ctx.workspace.id) : [],
    ctx.workspace ? ctx.repo.getDrafts(ctx.workspace.id) : [],
  ]);

  const stages = ['Drafted', 'Test sent', 'Contacted', 'Replied', 'Chat booked', 'Closed'];
  const funnelItems = stages.map((st, idx) => ({
    label: st,
    value: pipeline.filter((p) => p.stage === st).length,
    color: idx === 3 || idx === 4 ? 'var(--verified)' : idx === 1 ? 'var(--proof-red)' : 'var(--ink)',
  }));

  const sectorCounts = {};
  const cityCounts = {};
  for (const s of startups) {
    sectorCounts[s.sector] = (sectorCounts[s.sector] || 0) + 1;
    cityCounts[s.city] = (cityCounts[s.city] || 0) + 1;
  }

  const outcomeCounts = {};
  for (const e of Object.values(evidenceMap)) {
    outcomeCounts[e.outcome] = (outcomeCounts[e.outcome] || 0) + 1;
  }

  const contactedOrBeyond = pipeline.filter((p) =>
    ['Contacted', 'Replied', 'Chat booked', 'Closed'].includes(p.stage)
  ).length;
  const repliedOrBooked = pipeline.filter((p) =>
    ['Replied', 'Chat booked'].includes(p.stage)
  ).length;
  const replyRate = contactedOrBeyond > 0 ? `${Math.round((repliedOrBooked / contactedOrBeyond) * 100)}%` : '—';

  const toneCounts = {};
  for (const d of drafts) {
    toneCounts[d.tone] = (toneCounts[d.tone] || 0) + 1;
  }

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <SectionHeader
        eyebrow="09 / ANALYTICS"
        title="Outreach & dataset telemetry"
        italicWord="telemetry"
        subtitle="Hand-built SVG charts tracking your funnel alongside the canonical startup dataset."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Your Pipeline Funnel
            </h2>
            <span className="font-mono text-xs">Reply rate: <strong>{replyRate}</strong></span>
          </div>
          {pipeline.length === 0 ? (
            <EmptyState title="No outreach funnel data yet." description="Generate drafts or log outreach stages to populate your funnel." />
          ) : (
            <SvgBarChart items={funnelItems} />
          )}
        </section>

        <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Draft Tones Used ({drafts.length} drafts)
          </h2>
          {drafts.length === 0 ? (
            <EmptyState title="No drafts generated yet." description="Tone breakdown appears once you generate drafts." />
          ) : (
            <SvgBarChart
              items={Object.entries(toneCounts).map(([label, value]) => ({ label, value }))}
              accent="var(--proof-red)"
            />
          )}
        </section>

        <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Dataset Sector Mix ({startups.length} Startups)
          </h2>
          <SvgBarChart
            items={Object.entries(sectorCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([label, value]) => ({ label, value }))}
          />
        </section>

        <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            Email Evidence Outcome Mix ({Object.keys(evidenceMap).length} Founders)
          </h2>
          <SvgBarChart
            items={Object.entries(outcomeCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([label, value]) => ({
                label,
                value,
                color: label === 'confirmed' || label === 'likely' ? 'var(--verified)' : label === 'rejected' ? 'var(--proof-red)' : 'var(--caution)',
              }))}
          />
        </section>
      </div>
    </AppShell>
  );
}
