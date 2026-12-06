import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withWorkspaceContext } from '@/lib/api-helpers.js';
import { sendTestEmail } from '@/lib/services/brevo.js';

const SendTestSchema = z.object({
  draftId: z.string().optional(),
  founderId: z.string().min(1),
  subject: z.string().min(1).max(200),
  body: z.string().min(5).max(4000),
});

const WORKSPACE_HOURLY_LIMIT = 5;
const GLOBAL_DAILY_LIMIT = 50;

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const raw = await req.json();
    const parsed = SendTestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid send-test payload (subject max 200, body max 4000 chars).' },
        { status: 400 }
      );
    }

    // DB-backed rate limiting (never relies on process memory across serverless instances)
    const { workspaceCount, globalDayCount } = await repo.countRecentSends(workspace.id, 60);
    if (workspaceCount >= WORKSPACE_HOURLY_LIMIT) {
      return NextResponse.json(
        { error: `Rate limit reached: max ${WORKSPACE_HOURLY_LIMIT} test sends per workspace per hour.` },
        { status: 429 }
      );
    }
    if (globalDayCount >= GLOBAL_DAILY_LIMIT) {
      return NextResponse.json(
        { error: `Global daily limit reached (${GLOBAL_DAILY_LIMIT}/day).` },
        { status: 429 }
      );
    }

    const ip = req.headers.get('x-forwarded-for') || 'local';
    const ipHash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);

    try {
      // Recipient is strictly process.env.TEST_RECIPIENT_EMAIL inside sendTestEmail
      const result = await sendTestEmail({
        subject: parsed.data.subject,
        body: parsed.data.body,
      });

      await repo.logSend(workspace.id, ipHash, result.messageId, result.status);

      if (parsed.data.draftId) {
        const drafts = await repo.getDrafts(workspace.id);
        const existing = drafts.find((d) => d.id === parsed.data.draftId);
        if (existing) {
          await repo.upsertDraft(workspace.id, { ...existing, status: 'test_sent' });
        }
      }

      // Advance pipeline and seed day 3/7/14 follow-up drafts (never auto-sent)
      await repo.upsertPipeline(workspace.id, parsed.data.founderId, { stage: 'Test sent' });
      const profile = await repo.getProfile(workspace.id);
      const cadence = profile?.followupCadence || [3, 7, 14];
      const existingFollowups = await repo.getFollowups(workspace.id);
      const hasForFounder = existingFollowups.some((f) => f.founderId === parsed.data.founderId);

      if (!hasForFounder) {
        const founders = await repo.getFounders();
        const founder = founders.find((f) => f.id === parsed.data.founderId);
        const firstName = (founder?.name || 'there').split(/\s+/)[0];
        const sig = profile?.signature || `Best,\n${profile?.name || 'Candidate'}`;

        for (const day of cadence) {
          const due = new Date(Date.now() + day * 24 * 60 * 60 * 1000).toISOString();
          await repo.upsertFollowup(workspace.id, {
            founderId: parsed.data.founderId,
            dayOffset: day,
            dueAt: due,
            subject: `Re: ${parsed.data.subject}`,
            body: `Hi ${firstName},\n\nBumping this briefly in case it got buried — happy to share a 2-minute Loom or code link if helpful.\n\n${sig}`,
            status: 'due',
          });
        }
      }

      await repo.logActivity(workspace.id, `test_send_${result.mode}`, {
        founderId: parsed.data.founderId,
        messageId: result.messageId,
      });

      return NextResponse.json(result);
    } catch (err) {
      await repo.logSend(workspace.id, ipHash, null, 'error');
      return NextResponse.json(
        { error: err.message || 'Failed to send test email' },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }
  });
}
