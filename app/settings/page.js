import AppShell from '@/components/AppShell';
import SettingsClient from '@/components/SettingsClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const ctx = await getPageContext();
  const initialProfile = ctx.workspace ? await ctx.repo.getProfile(ctx.workspace.id) : null;
  const sendMode =
    process.env.BREVO_API_KEY &&
    process.env.BREVO_SENDER_EMAIL &&
    process.env.TEST_RECIPIENT_EMAIL
      ? 'brevo'
      : 'dry-run';

  return (
    <AppShell
      workspaceCode={ctx.workspaceCode}
      dbMode={ctx.dbMode}
      degraded={ctx.degraded}
      dueFollowupsCount={ctx.dueFollowupsCount}
    >
      <SettingsClient
        workspaceCode={ctx.workspaceCode}
        initialProfile={initialProfile}
        sendMode={sendMode}
        dbMode={ctx.dbMode}
      />
    </AppShell>
  );
}
