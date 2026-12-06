import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';
import { composeDraft } from '@/lib/services/composer.js';

const GenerateSchema = z.object({
  action: z.literal('generate'),
  founderIds: z.array(z.string().min(1)).min(1).max(30),
  tone: z.enum(['crisp', 'warm', 'builder', 'research']).optional(),
});

const UpsertSchema = z.object({
  action: z.literal('save'),
  id: z.string().optional(),
  founderId: z.string().min(1),
  tone: z.enum(['crisp', 'warm', 'builder', 'research']).default('crisp'),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(4000),
  footnotes: z.array(z.any()).default([]),
  status: z.enum(['draft', 'approved', 'test_sent', 'scheduled_sim']).default('draft'),
  scheduledAt: z.string().nullable().optional(),
});

const DeleteSchema = z.object({
  action: z.literal('delete'),
  draftId: z.string().min(1),
});

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const drafts = await repo.getDrafts(workspace.id);
    return NextResponse.json({ drafts });
  });
}

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const raw = await req.json();

    if (raw?.action === 'generate') {
      const parsed = GenerateSchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid generate payload' }, { status: 400 });
      }
      const [profile, startups, founders, evidenceMap] = await Promise.all([
        repo.getProfile(workspace.id),
        repo.getStartups(),
        repo.getFounders(),
        repo.getEmailEvidenceMap(),
      ]);
      const startupMap = new Map(startups.map((s) => [s.id, s]));
      const founderMap = new Map(founders.map((f) => [f.id, f]));
      const tone = parsed.data.tone || profile?.defaultTone || 'crisp';

      const created = [];
      for (const fId of parsed.data.founderIds) {
        const founder = founderMap.get(fId);
        if (!founder) continue;
        const startup = startupMap.get(founder.startupId);
        if (!startup) continue;

        const emailEvidence = evidenceMap[fId] || null;
        const composed = await composeDraft({ profile, startup, founder, emailEvidence, tone });
        if (composed.insufficientFacts) continue;
        const saved = await repo.upsertDraft(workspace.id, {
          founderId: fId,
          ...composed,
          status: 'draft',
        });
        await repo.upsertPipeline(workspace.id, fId, { stage: 'Drafted' });
        created.push(saved);
      }
      await repo.logActivity(workspace.id, 'drafts_generated', { count: created.length, tone });
      return NextResponse.json({ created, drafts: await repo.getDrafts(workspace.id) });
    }

    if (raw?.action === 'delete') {
      const parsed = DeleteSchema.safeParse(raw);
      if (!parsed.success) return NextResponse.json({ error: 'Invalid delete payload' }, { status: 400 });
      await repo.deleteDraft(workspace.id, parsed.data.draftId);
      return NextResponse.json({ drafts: await repo.getDrafts(workspace.id) });
    }

    const parsed = UpsertSchema.safeParse({ action: 'save', ...raw });
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid draft payload', issues: parsed.error.issues }, { status: 400 });
    }
    const { action: _ignored, ...draftData } = parsed.data;
    const saved = await repo.upsertDraft(workspace.id, draftData);
    return NextResponse.json({ draft: saved, drafts: await repo.getDrafts(workspace.id) });
  });
}
