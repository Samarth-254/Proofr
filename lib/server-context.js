import 'server-only';
import { cache } from 'react';
import { getRepo } from './repo/index.js';
import { readWorkspaceFromCookie } from './auth/session.js';

export const getPageContext = cache(async function getPageContext() {
  const repo = await getRepo();
  const ws = await readWorkspaceFromCookie(repo);
  const dueFollowupsCount = ws ? await repo.getDueFollowupsCount(ws.id) : 0;
  return {
    repo,
    workspace: ws,
    workspaceCode: ws?.code || 'FN-GUEST',
    dbMode: repo.mode,
    degraded: repo.degraded,
    dueFollowupsCount,
  };
});
