import { NextResponse } from 'next/server';
import { withWorkspaceContext } from '@/lib/api-helpers.js';
import { scoreFounderMatch } from '@/lib/services/matcher.js';

export async function GET() {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const [profile, startups, founders, evidenceMap] = await Promise.all([
      repo.getProfile(workspace.id),
      repo.getStartups(),
      repo.getFounders(),
      repo.getEmailEvidenceMap(),
    ]);

    const startupMap = new Map(startups.map((s) => [s.id, s]));
    const rows = founders
      .map((founder) => {
        const startup = startupMap.get(founder.startupId);
        if (!startup) return null;
        const emailEvidence = evidenceMap[founder.id] || null;
        const match = scoreFounderMatch(profile, startup, founder, emailEvidence);
        return {
          founder,
          startup,
          emailEvidence,
          score: match.score,
          reasons: match.reasons,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .map((row, idx) => ({ ...row, rank: idx + 1 }));

    return NextResponse.json({ rows, hasProfile: Boolean(profile?.name) });
  });
}
