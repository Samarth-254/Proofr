import AppShell from '@/components/AppShell';
import DiscoverClient from '@/components/DiscoverClient';
import { getPageContext } from '@/lib/server-context';
import { scoreFounderMatch } from '@/lib/services/matcher';

export const dynamic = 'force-dynamic';

export default async function DiscoverPage() {
  const ctx = await getPageContext();
  const [profile, startups, founders, evidenceMap, lists] = await Promise.all([
    ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
    ctx.repo.getStartups(),
    ctx.repo.getFounders(),
    ctx.repo.getEmailEvidenceMap(),
    ctx.workspace ? ctx.repo.getLists(ctx.workspace.id) : [],
  ]);

  const startupMap = new Map(startups.map((s) => [s.id, s]));
  const rows = founders
    .map((founder) => {
      const startup = startupMap.get(founder.startupId);
      if (!startup) return null;
      const emailEvidence = evidenceMap[founder.id] || null;
      const match = scoreFounderMatch(profile, startup, founder, emailEvidence);
      return { founder, startup, emailEvidence, score: match.score, reasons: match.reasons };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <DiscoverClient
        initialRows={rows}
        initialLists={lists}
        hasProfile={Boolean(profile?.name)}
      />
    </AppShell>
  );
}
