import dns from 'node:dns/promises';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { detectMxProvider } from '@/lib/services/email-intel.js';

const DomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter a valid bare domain (e.g. razorpay.com)');

const rateWindow = new Map();

export async function GET(req) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const now = Date.now();
  const recent = (rateWindow.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 12) {
    return NextResponse.json({ error: 'Rate limit exceeded (12 checks/min).' }, { status: 429 });
  }
  recent.push(now);
  rateWindow.set(ip, recent);

  const url = new URL(req.url);
  const rawDomain = (url.searchParams.get('domain') || '').replace(/^https?:\/\//i, '').split('/')[0];
  const parsed = DomainSchema.safeParse(rawDomain);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const domain = parsed.data;
  let mxRecords = [];
  let hasSpf = false;
  let hasDmarc = false;

  try {
    mxRecords = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority);
  } catch {}
  try {
    const txt = await dns.resolveTxt(domain);
    hasSpf = txt.some((c) => c.join('').toLowerCase().includes('v=spf1'));
  } catch {}
  try {
    const dmarc = await dns.resolveTxt(`_dmarc.${domain}`);
    hasDmarc = dmarc.some((c) => c.join('').toLowerCase().includes('v=dmarc1'));
  } catch {}

  return NextResponse.json({
    domain,
    hasMx: mxRecords.length > 0,
    mxProvider: detectMxProvider(mxRecords),
    mxHosts: mxRecords.slice(0, 3).map((m) => m.exchange),
    hasSpf,
    hasDmarc,
    checkedAt: new Date().toISOString(),
  });
}
