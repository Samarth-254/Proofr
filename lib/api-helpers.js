import 'server-only';
import { NextResponse } from 'next/server';
import { getRepo } from './repo/index.js';
import {
  getOrCreateWorkspace,
  signWorkspaceToken,
  workspaceCookieOptions,
} from './auth/session.js';

export async function withWorkspaceContext(handler) {
  try {
    const repo = await getRepo();
    const { workspace, isNew } = await getOrCreateWorkspace(repo);
    const response = await handler({ repo, workspace });
    if (isNew && response instanceof NextResponse) {
      const token = signWorkspaceToken(workspace.id);
      response.cookies.set(workspaceCookieOptions(token));
    }
    return response;
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
