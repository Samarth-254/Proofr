import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), name: z.string().min(1).max(80) }),
  z.object({ action: z.literal('rename'), listId: z.string().min(1), name: z.string().min(1).max(80) }),
  z.object({ action: z.literal('delete'), listId: z.string().min(1) }),
  z.object({ action: z.literal('add'), listId: z.string().min(1), founderIds: z.array(z.string().min(1)).min(1) }),
  z.object({ action: z.literal('remove'), listId: z.string().min(1), founderId: z.string().min(1) }),
]);

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const lists = await repo.getLists(workspace.id);
    return NextResponse.json({ lists });
  });
}

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const body = await req.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid list action' }, { status: 400 });
    }
    const d = parsed.data;
    if (d.action === 'create') {
      const created = await repo.createList(workspace.id, d.name.trim());
      await repo.logActivity(workspace.id, 'list_created', { name: created.name });
      return NextResponse.json({ list: created });
    }
    if (d.action === 'rename') {
      await repo.renameList(workspace.id, d.listId, d.name.trim());
    } else if (d.action === 'delete') {
      await repo.deleteList(workspace.id, d.listId);
    } else if (d.action === 'add') {
      await repo.addToList(workspace.id, d.listId, d.founderIds);
      await repo.logActivity(workspace.id, 'list_items_added', { count: d.founderIds.length });
    } else if (d.action === 'remove') {
      await repo.removeFromList(workspace.id, d.listId, d.founderId);
    }
    const lists = await repo.getLists(workspace.id);
    return NextResponse.json({ lists });
  });
}
