import AppShell from '@/components/AppShell';
import OutreachClient from '@/components/OutreachClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function OutreachPage() {
  const ctx = await getPageContext();
  const [pipeline, founders, startups] = await Promise.all([
    ctx.workspace ? ctx.repo.getPipeline(ctx.workspace.id) : [],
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
      <OutreachClient initialPipeline={pipeline} founders={founders} startups={startups} />
    </AppShell>
  );
}
