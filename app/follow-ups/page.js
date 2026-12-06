import AppShell from '@/components/AppShell';
import FollowupsClient from '@/components/FollowupsClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function FollowupsPage() {
  const ctx = await getPageContext();
  const [followups, founders, startups] = await Promise.all([
    ctx.workspace ? ctx.repo.getFollowups(ctx.workspace.id) : [],
    ctx.repo.getFounders(),
    ctx.repo.getStartups(),
  ]);

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <FollowupsClient initialFollowups={followups} founders={founders} startups={startups} />
    </AppShell>
  );
}
