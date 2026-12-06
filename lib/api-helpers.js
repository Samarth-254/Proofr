import 'server-only';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getRepo } from './repo/index.js';
import {
  getOrCreateWorkspace,
  signWorkspaceToken,
  workspaceCookieOptions,
} from './auth/session.js';
import { generateWorkspaceCode } from './auth/workspace.js';

export async function withWorkspaceContext(handler) {
  try {
    const repo = await getRepo();
    const hasClerk = Boolean(
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
    );

    if (hasClerk) {
      const { userId } = await auth();
      if (!userId) {
        return NextResponse.json({ error: 'Unauthorized — please sign in.' }, { status: 401 });
      }
      let workspace = await repo.getWorkspaceById(userId);
      if (!workspace) {
        workspace = await repo.createWorkspace(userId, generateWorkspaceCode());
      }
      return await handler({ repo, workspace });
    }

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
