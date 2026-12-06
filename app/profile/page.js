import AppShell from '@/components/AppShell';
import ProfileClient from '@/components/ProfileClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const ctx = await getPageContext();
  const initialProfile = ctx.workspace ? await ctx.repo.getProfile(ctx.workspace.id) : null;

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <ProfileClient initialProfile={initialProfile} />
    </AppShell>
  );
}
