import 'server-only';
import { getRepo } from './repo/index.js';
import { readWorkspaceFromCookie } from './auth/session.js';

export async function getPageContext() {
  const repo = await getRepo();
  const ws = await readWorkspaceFromCookie(repo);
  let dueFollowupsCount = 0;
  if (ws) {
    const followups = await repo.getFollowups(ws.id);
    dueFollowupsCount = followups.filter((f) => f.status === 'due').length;
  }
  return {
    repo,
    workspace: ws,
    workspaceCode: ws?.code || 'FN-GUEST',
    dbMode: repo.mode,
    degraded: repo.degraded,
    dueFollowupsCount,
  };
}
