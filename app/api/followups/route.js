import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';

const UpdateSchema = z.object({
  id: z.string().min(1),
  subject: z.string().min(1).max(200).optional(),
  body: z.string().min(1).max(4000).optional(),
  status: z.enum(['due', 'snoozed', 'dismissed', 'test_sent']).optional(),
  dueAt: z.string().optional(),
});

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const followups = await repo.getFollowups(workspace.id);
    return NextResponse.json({ followups });
  });
}

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const raw = await req.json();
    const parsed = UpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid follow-up update' }, { status: 400 });
    }
    const existing = (await repo.getFollowups(workspace.id)).find((f) => f.id === parsed.data.id);
    if (!existing) {
      return NextResponse.json({ error: 'Follow-up not found' }, { status: 404 });
    }
    const updated = await repo.upsertFollowup(workspace.id, { ...existing, ...parsed.data });
    await repo.logActivity(workspace.id, 'followup_updated', {
      id: updated.id,
      status: updated.status,
    });
    return NextResponse.json({ item: updated, followups: await repo.getFollowups(workspace.id) });
  });
}
