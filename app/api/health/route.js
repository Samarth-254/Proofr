import { NextResponse } from 'next/server';
import { getRepo } from '@/lib/repo/index.js';

export async function GET() {
  const repo = await getRepo();
  const brevoReady = Boolean(
    process.env.BREVO_API_KEY &&
      process.env.BREVO_SENDER_EMAIL &&
      process.env.TEST_RECIPIENT_EMAIL
  );
  return NextResponse.json({
    db: repo.mode,
    degraded: repo.degraded,
    send: brevoReady ? 'brevo' : 'dry-run',
  });
}
