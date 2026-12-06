import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Chip, ProofStamp, SectionHeader } from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';
import { scoreFounderMatch } from '@/lib/services/matcher';

export const dynamic = 'force-dynamic';

export default async function DeskPage() {
  const ctx = await getPageContext();
  const [profile, startups, founders, evidenceMap, lists, drafts, pipeline, followups, activity] =
    await Promise.all([
      ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
      ctx.repo.getStartups(),
      ctx.repo.getFounders(),
      ctx.repo.getEmailEvidenceMap(),
      ctx.workspace ? ctx.repo.getLists(ctx.workspace.id) : [],
      ctx.workspace ? ctx.repo.getDrafts(ctx.workspace.id) : [],
      ctx.workspace ? ctx.repo.getPipeline(ctx.workspace.id) : [],
      ctx.workspace ? ctx.repo.getFollowups(ctx.workspace.id) : [],
      ctx.workspace ? ctx.repo.getActivity(ctx.workspace.id, 6) : [],
    ]);

  if (!profile?.name) {
    redirect('/profile');
  }

  const startupMap = new Map(startups.map((s) => [s.id, s]));
  const topMatches = founders
    .map((f) => {
      const s = startupMap.get(f.startupId);
      if (!s) return null;
      const ev = evidenceMap[f.id] || null;
      const m = scoreFounderMatch(profile, s, f, ev);
      return { founder: f, startup: s, emailEvidence: ev, score: m.score, topReason: m.reasons[0] };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const dueFollowups = followups.filter((f) => f.status === 'due');
  const draftsAwaiting = drafts.filter((d) => d.status === 'draft');
  const funnelStages = ['Drafted', 'Test sent', 'Contacted', 'Replied', 'Chat booked'];

  const checklist = [
    { label: 'Upload CV or load demo persona', done: Boolean(profile?.name), href: '/profile' },
    { label: 'Shortlist founders into a target list', done: lists.length > 0, href: '/discover' },
    { label: 'Generate footnoted outreach drafts', done: drafts.length > 0, href: '/drafts' },
    { label: 'Run a dry-run or owner test send', done: pipeline.some((p) => p.stage !== 'Drafted'), href: '/drafts' },
  ];

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <SectionHeader
        eyebrow="01 / PROOFREADER'S DESK"
        title="Today's outreach desk"
        italicWord="outreach"
        subtitle={
          profile?.name
            ? `Signed in as ${profile.name} (${profile.college || 'Candidate'}) · ${startups.length} startups & ${founders.length} founders indexed.`
            : `Start by uploading your CV or loading the demo persona in Profile.`
        }
        right={
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
          >
            Open Founder Ledger <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        }
      />

      {/* Pipeline Funnel Strip */}
      <section className="mb-6 grid grid-cols-2 sm:grid-cols-5 border border-[var(--rule)] bg-[var(--paper)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)]">
        {funnelStages.map((st) => {
          const count = pipeline.filter((p) => p.stage === st).length;
          return (
            <Link key={st} href="/outreach" className="p-3.5 hover:bg-[var(--paper-2)]/50 transition-colors">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">{st}</p>
              <p className="mt-0.5 font-serif text-3xl text-[var(--ink)]">{count}</p>
            </Link>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Onboarding + Queue */}
        <div className="lg:col-span-4 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Onboarding Checklist
            </h2>
            <ul className="space-y-2">
              {checklist.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} className="flex items-center gap-2.5 text-sm hover:text-[var(--proof-red)]">
                    {c.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--verified)] shrink-0" strokeWidth={1.5} />
                    ) : (
                      <Circle className="h-4 w-4 text-[var(--ink-2)] shrink-0" strokeWidth={1.5} />
                    )}
                    <span className={c.done ? 'line-through text-[var(--ink-2)]' : 'text-[var(--ink)]'}>
                      {c.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Today&apos;s Queue
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <Link href="/drafts" className="border border-[var(--rule)] bg-[var(--paper-2)]/50 p-3 hover:border-[var(--ink)]">
                <p className="font-serif text-3xl">{draftsAwaiting.length}</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Drafts awaiting review</p>
              </Link>
              <Link href="/follow-ups" className="border border-[var(--rule)] bg-[var(--paper-2)]/50 p-3 hover:border-[var(--ink)]">
                <p className="font-serif text-3xl">{dueFollowups.length}</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Follow-ups due</p>
              </Link>
            </div>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-2">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Data Health
            </h2>
            <div className="font-mono text-xs space-y-1 text-[var(--ink-2)]">
              <div className="flex justify-between">
                <span>Startups / Founders</span>
                <span className="text-[var(--ink)]">{startups.length} / {founders.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Entry-level friendly</span>
                <span className="text-[var(--ink)]">{startups.filter((s) => s.entryLevelFriendly?.flag).length}</span>
              </div>
              <div className="flex justify-between">
                <span>Storage adapter</span>
                <span className="text-[var(--ink)] uppercase">{ctx.dbMode}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Top Matches + Recent Activity */}
        <div className="lg:col-span-8 space-y-6">
          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
                Top 5 Matches
              </h2>
              <Link href="/discover" className="font-mono text-xs underline">
                View all {founders.length} →
              </Link>
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {topMatches.map((m, idx) => (
                <div key={m.founder.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex items-baseline gap-3">
                    <span className="font-serif text-2xl text-[var(--ink-2)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <Link href={`/dossier/${m.founder.id}`} className="font-semibold text-sm underline decoration-[var(--rule)] hover:text-[var(--proof-red)]">
                        {m.founder.name}
                      </Link>
                      <p className="text-xs text-[var(--ink-2)]">
                        {m.startup.name} ({m.startup.city}) · {m.topReason?.label || m.startup.sector}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <ProofStamp outcome={m.emailEvidence?.outcome || 'unknown'} />
                    <Chip>{m.score} pts</Chip>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              Recent Activity
            </h2>
            {activity.length === 0 ? (
              <p className="text-xs text-[var(--ink-2)]">No activity recorded in this workspace yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--rule)] font-mono text-xs">
                {activity.map((a) => (
                  <li key={a.id} className="flex justify-between gap-2 py-2">
                    <span className="text-[var(--ink)]">{a.type}</span>
                    <span className="text-[var(--ink-2)]">{String(a.at).slice(0, 19).replace('T', ' ')}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
