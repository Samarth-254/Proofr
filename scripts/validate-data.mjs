import fs from 'node:fs/promises';
import path from 'node:path';
import {
  StartupSchema,
  FounderSchema,
  PublicEmailSchema,
  EmailBenchmarkEntrySchema,
} from '../lib/schemas.js';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');

const RAW_EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function assertNoRawEmails(obj, label) {
  const str = JSON.stringify(obj);
  const matches = str.match(RAW_EMAIL_RE) || [];
  const raw = matches.filter((m) => !m.includes('***@'));
  if (raw.length > 0) {
    throw new Error(`RAW EMAIL LEAK DETECTED in ${label}: ${raw.slice(0, 3).join(', ')}`);
  }
}

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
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

async function main() {
  const startupsRaw = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'startups.json'), 'utf8'));
  const foundersRaw = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'founders.json'), 'utf8'));
  const publicEmailsRaw = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'public-emails.json'), 'utf8'));

  assertNoRawEmails(startupsRaw, 'startups.json');
  assertNoRawEmails(foundersRaw, 'founders.json');
  assertNoRawEmails(publicEmailsRaw, 'public-emails.json');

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

  // Optional benchmark check if already generated
  try {
    const benchRaw = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'email-benchmark.json'), 'utf8'));
    assertNoRawEmails(benchRaw, 'email-benchmark.json');
    for (const entry of benchRaw.entries || []) {
      EmailBenchmarkEntrySchema.parse(entry);
    }
    console.log(`Validated email-benchmark.json (${(benchRaw.entries || []).length} entries).`);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  // Sample URL resolution check (40 URLs)
  const urlsToTest = [];
  const step = Math.max(1, Math.floor(startups.length / 40));
  for (let i = 0; i < startups.length && urlsToTest.length < 40; i += step) {
    urlsToTest.push(startups[i].discoveredFrom);
  }
  const results = await Promise.all(urlsToTest.map((u) => checkUrl(u)));
  const okCount = results.filter(Boolean).length;

  console.log(`Data validation PASSED:`);
  console.log(`- Startups: ${startups.length}`);
  console.log(`- Founders: ${founders.length}`);
  console.log(`- Public masked emails: ${publicEmails.length}`);
  console.log(`- Zero raw emails in /data/*.json`);
  console.log(`- Sample URL resolution: ${okCount}/${urlsToTest.length} resolved OK`);
}

main().catch((err) => {
  console.error('Data validation FAILED:', err.message);
  process.exit(1);
});
