import AppShell from '@/components/AppShell';
import ListsClient from '@/components/ListsClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function ListsPage() {
  const ctx = await getPageContext();
  const [lists, founders, startups, evidenceMap, profile] = await Promise.all([
    ctx.workspace ? ctx.repo.getLists(ctx.workspace.id) : [],
    ctx.repo.getFounders(),
    ctx.repo.getStartups(),
    ctx.repo.getEmailEvidenceMap(),
    ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
  ]);

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <ListsClient
        initialLists={lists}
        founders={founders}
        startups={startups}
        evidenceMap={evidenceMap}
        profile={profile}
      />
    </AppShell>
  );
}
