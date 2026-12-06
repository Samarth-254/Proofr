import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import {
  WORKSPACE_COOKIE_NAME,
  signWorkspaceToken,
  verifyWorkspaceToken,
  generateWorkspaceCode,
} from './workspace.js';

/**
 * Get existing workspace ID from signed cookie, or create a new workspace in `repo`.
 * Note: Next.js Server Components cannot set cookies; `ensureWorkspace` sets it in Route Handlers.
 */
export async function readWorkspaceFromCookie(repo) {
  const cookieStore = await cookies();
  const token = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value;
  const wsId = verifyWorkspaceToken(token);
  if (!wsId) return null;
  return repo.getWorkspaceById(wsId);
}

export async function getOrCreateWorkspace(repo) {
  const existing = await readWorkspaceFromCookie(repo);
  if (existing) return { workspace: existing, isNew: false };

  const id = crypto.randomUUID();
  const code = generateWorkspaceCode();
  const ws = await repo.createWorkspace(id, code);
  return { workspace: ws, isNew: true };
}

export function workspaceCookieOptions(token) {
  return {
    name: WORKSPACE_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 90,
  };
}

export { WORKSPACE_COOKIE_NAME, signWorkspaceToken, verifyWorkspaceToken };
