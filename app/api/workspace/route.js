import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';
import { WORKSPACE_COOKIE_NAME, signWorkspaceToken, workspaceCookieOptions } from '@/lib/auth/session.js';
import { getRepo } from '@/lib/repo/index.js';

const ResumeSchema = z.object({
  code: z.string().regex(/^FN-[A-Z0-9]{4}-[A-Z0-9]{4}$/i),
});

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const profile = await repo.getProfile(workspace.id);
    const activity = await repo.getActivity(workspace.id, 25);
    return NextResponse.json({ workspace, profile, activity, dbMode: repo.mode, degraded: repo.degraded });
  });
}

export async function POST(req) {
  try {
    const body = await req.json();
    const parsed = ResumeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid workspace code format (expected FN-XXXX-XXXX).' }, { status: 400 });
    }
    const repo = await getRepo();
    const found = await repo.getWorkspaceByCode(parsed.data.code.toUpperCase());
    if (!found) {
      return NextResponse.json({ error: 'Workspace code not found.' }, { status: 404 });
    }
    const res = NextResponse.json({ workspace: found });
    res.cookies.set(workspaceCookieOptions(signWorkspaceToken(found.id)));
    return res;
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    await repo.deleteWorkspace(workspace.id);
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(WORKSPACE_COOKIE_NAME);
    return res;
  });
}
