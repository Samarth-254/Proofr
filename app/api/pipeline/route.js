import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';

const STAGES = ['Drafted', 'Test sent', 'Contacted', 'Replied', 'Chat booked', 'Closed'];

const UpdateSchema = z.object({
  founderId: z.string().min(1),
  stage: z.enum(STAGES).optional(),
  notes: z.string().max(2000).optional(),
  nextFollowupAt: z.string().nullable().optional(),
});

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const pipeline = await repo.getPipeline(workspace.id);
    return NextResponse.json({ pipeline, stages: STAGES });
  });
}

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const body = await req.json();
    const parsed = UpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid pipeline update' }, { status: 400 });
    }
    const { founderId, ...patch } = parsed.data;
    const item = await repo.upsertPipeline(workspace.id, founderId, patch);
    if (patch.stage) {
      await repo.logActivity(workspace.id, 'pipeline_stage_changed', {
        founderId,
        stage: patch.stage,
      });
    }
    return NextResponse.json({ item, pipeline: await repo.getPipeline(workspace.id) });
  });
}
