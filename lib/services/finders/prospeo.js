import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { maskEmail } from '../email-intel.js';

function cacheKey(provider, name, domain) {
  return crypto
    .createHash('sha256')
    .update(`${provider}|${name.toLowerCase().trim()}|${domain.toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Prospeo Email Finder adapter (terms: cache locally, publish masked/aggregates only).
 * Keys ONLY from env (PROSPEO_API_KEY). Missing key = skipped cleanly.
 */
export async function findWithProspeo({
  name,
  domain,
  cacheDir = path.join(process.cwd(), 'private', 'finder-cache'),
  apiKey = process.env.PROSPEO_API_KEY,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    return { status: 'skipped_no_key', provider: 'prospeo', maskedAddress: null, rawAddress: null, confidence: null, sources: [], creditsUsed: 0, cached: false };
  }

  const key = cacheKey('prospeo', name, domain);
  const cachePath = path.join(cacheDir, `prospeo_${key}.json`);
  try {
    const cached = JSON.parse(await fs.readFile(cachePath, 'utf8'));
    return { ...cached, creditsUsed: 0, cached: true };
  } catch {}

  const parts = String(name || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ') || '';

  const res = await fetchImpl('https://api.prospeo.io/email-finder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-KEY': apiKey },
    body: JSON.stringify({ first_name: firstName, last_name: lastName, company: domain }),
  });
  if (!res.ok) {
    return { status: 'error', provider: 'prospeo', maskedAddress: null, rawAddress: null, confidence: null, sources: [], creditsUsed: 0, cached: false };
  }

  const json = await res.json();
  const email = json?.response?.email || null;
  const statusStr = json?.response?.email_status || (email ? 'found' : 'not_found');
  const out = {
    status: email ? statusStr.toLowerCase() : 'not_found',
    provider: 'prospeo',
    maskedAddress: email ? maskEmail(email) : null,
    rawAddress: email,
    confidence: email ? 80 : null,
    sources: [],
    creditsUsed: email ? 1 : 0,
    cached: false,
  };

  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(out, null, 2));
  return out;
}
