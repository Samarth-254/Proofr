import AppShell from '@/components/AppShell';
import DraftsClient from '@/components/DraftsClient';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function DraftsPage({ searchParams }) {
  const sp = await searchParams;
  const ctx = await getPageContext();
  const [drafts, founders, startups, evidenceMap, profile] = await Promise.all([
    ctx.workspace ? ctx.repo.getDrafts(ctx.workspace.id) : [],
    ctx.repo.getFounders(),
    ctx.repo.getStartups(),
    ctx.repo.getEmailEvidenceMap(),
    ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
  ]);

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
      <DraftsClient
        initialDrafts={drafts}
        founders={founders}
        startups={startups}
        evidenceMap={evidenceMap}
        profile={profile}
        sendMode={sendMode}
        initialFounderId={sp?.founder || null}
      />
    </AppShell>
  );
}
