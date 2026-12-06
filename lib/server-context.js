import 'server-only';
import { cache } from 'react';
import { auth } from '@clerk/nextjs/server';
import { getRepo } from './repo/index.js';
import { readWorkspaceFromCookie } from './auth/session.js';
import { generateWorkspaceCode } from './auth/workspace.js';

export const getPageContext = cache(async function getPageContext() {
  const repo = await getRepo();
  const hasClerk = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );

  let ws = null;
  if (hasClerk) {
    const { userId } = await auth();
    if (userId) {
      ws = await repo.getWorkspaceById(userId);
      if (!ws) {
        ws = await repo.createWorkspace(userId, generateWorkspaceCode());
      }
    }
  } else {
    ws = await readWorkspaceFromCookie(repo);
  }

  const dueFollowupsCount = ws ? await repo.getDueFollowupsCount(ws.id) : 0;
  return {
    repo,
    workspace: ws,
    workspaceCode: ws?.code || 'FN-GUEST',
    dbMode: repo.mode,
    degraded: repo.degraded,
    dueFollowupsCount,
    hasClerk,
  };
});
