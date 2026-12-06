import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';

const SpikeSchema = z.object({
  text: z.string().min(3).max(300),
  tags: z.array(z.string()).default([]),
  pinned: z.boolean().default(true),
});

const ProfileSchema = z.object({
  name: z.string().max(120).default(''),
  college: z.string().max(120).default(''),
  graduationYear: z.string().max(20).default('2026'),
  pastCompanies: z.array(z.string().max(80)).default([]),
  skills: z.array(z.string().max(60)).default([]),
  targetSectors: z.array(z.string().max(60)).default([]),
  targetCities: z.array(z.string().max(60)).default([]),
  targetStages: z.array(z.string().max(60)).default([]),
  whySmallStartups: z.string().max(400).default(''),
  whatBuiltProudOf: z.string().max(400).default(''),
  lookingForRole: z.string().max(160).default(''),
  githubUrl: z.string().max(240).default(''),
  portfolioUrl: z.string().max(240).default(''),
  defaultTone: z.enum(['crisp', 'warm', 'builder', 'research']).default('crisp'),
  signature: z.string().max(400).default(''),
  followupCadence: z.array(z.number().int().min(1).max(60)).min(1).max(5).default([3, 7, 14]),
  spikes: z.array(SpikeSchema).max(10).default([]),
});

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const profile = await repo.getProfile(workspace.id);
    return NextResponse.json({ profile, workspaceCode: workspace.code });
  });
}

export async function PUT(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const raw = await req.json();
    const parsed = ProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid profile payload', issues: parsed.error.issues }, { status: 400 });
    }
    const saved = await repo.saveProfile(workspace.id, parsed.data);
    await repo.logActivity(workspace.id, 'profile_updated', { name: saved.name, spikes: saved.spikes.length });
    return NextResponse.json({ profile: saved });
  });
}
