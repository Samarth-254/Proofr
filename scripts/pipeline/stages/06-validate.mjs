import path from 'node:path';
import {
  StartupSchema,
  FounderSchema,
  PublicEmailSchema,
  EmailBenchmarkEntrySchema,
} from '../../../lib/schemas.js';
import { readJsonSafe } from '../utils.mjs';

const RAW_EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export function assertNoRawEmails(obj, label) {
  const str = JSON.stringify(obj);
  const matches = str.match(RAW_EMAIL_RE) || [];
  const raw = matches.filter((m) => !m.includes('***@'));
  if (raw.length > 0) {
    throw new Error(`RAW EMAIL LEAK DETECTED in ${label}: ${raw.slice(0, 3).join(', ')}`);
  }
}

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': 'FootnoteValidator/1.0' },
      signal: controller.signal,
      redirect: 'follow',
    });
    if (res.status === 405 || res.status === 403) {
      const res2 = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'FootnoteValidator/1.0' },
        signal: controller.signal,
        redirect: 'follow',
      });
      return res2.status >= 200 && res2.status < 400;
    }
    return res.status >= 200 && res.status < 400;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const validateStage = {
  name: 'validate',
  ttlDays: 0,

  async run(ctx) {
    const { dataDir, flags } = ctx;

    const startupsRaw = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
    const foundersRaw = (await readJsonSafe(path.join(dataDir, 'founders.json'), [])) || [];
    const publicEmailsRaw = (await readJsonSafe(path.join(dataDir, 'public-emails.json'), [])) || [];
    const benchmarkRaw = await readJsonSafe(path.join(dataDir, 'email-benchmark.json'), null);

    assertNoRawEmails(startupsRaw, 'startups.json');
    assertNoRawEmails(foundersRaw, 'founders.json');
    assertNoRawEmails(publicEmailsRaw, 'public-emails.json');
    if (benchmarkRaw) assertNoRawEmails(benchmarkRaw, 'email-benchmark.json');

    const startups = startupsRaw.map((s) => StartupSchema.parse(s));
    const founders = foundersRaw.map((f) => FounderSchema.parse(f));
    const publicEmails = publicEmailsRaw.map((p) => PublicEmailSchema.parse(p));

    const startupIds = new Set();
    for (const s of startups) {
      if (startupIds.has(s.id)) throw new Error(`Duplicate startup id: ${s.id}`);
      startupIds.add(s.id);
    }

    const founderIds = new Set();
    for (const f of founders) {
      if (founderIds.has(f.id)) throw new Error(`Duplicate founder id: ${f.id}`);
      if (!startupIds.has(f.startupId)) {
        throw new Error(`Founder ${f.id} references missing startupId ${f.startupId}`);
      }
      founderIds.add(f.id);
    }

    if (benchmarkRaw?.entries) {
      for (const e of benchmarkRaw.entries) {
        EmailBenchmarkEntrySchema.parse(e);
      }
    }

    if (!flags.offline && startups.length > 0) {
      const sample = startups.slice(0, 10).map((s) => s.discoveredFrom);
      await Promise.all(sample.map((u) => checkUrl(u)));
    }

    return {
      added: 0,
      updated: 0,
      unchanged: startups.length + founders.length + publicEmails.length + (benchmarkRaw?.entries?.length || 0),
      stale: 0,
      failed: 0,
    };
  },
};
