import { Suspense } from 'react';
import Link from 'next/link';
import { Show, UserButton } from '@clerk/nextjs';
import AppShell from '@/components/AppShell';
import ProfileClient from '@/components/ProfileClient';
import StepOneOnboarding from '@/components/StepOneOnboarding';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const ctx = await getPageContext();
  const initialProfile = ctx.workspace ? await ctx.repo.getProfile(ctx.workspace.id) : null;

  // Step 1 focus: before a resume/profile is confirmed, do not show the full dashboard shell
  if (!initialProfile?.name) {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-[var(--rule)] bg-[var(--paper)] px-6 sm:px-10 py-4">
          <div className="max-w-[920px] mx-auto flex items-center justify-between">
            <Link href="/" className="font-serif text-2xl text-[var(--ink)]">
              Footnote
            </Link>
            {ctx.hasClerk && (
              <Suspense fallback={null}>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </Suspense>
            )}
          </div>
        </header>
        <main className="flex-1 max-w-[920px] w-full mx-auto px-6 sm:px-10 py-10">
          <StepOneOnboarding initialProfile={null} />
        </main>
      </div>
    );
  }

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
