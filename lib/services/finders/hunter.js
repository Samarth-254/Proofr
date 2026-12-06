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
 * Hunter.io Email Finder adapter (terms: cache locally, publish masked/aggregates only).
 * Keys ONLY from env (HUNTER_API_KEY). Missing key = skipped cleanly.
 */
export async function findWithHunter({
  name,
  domain,
  cacheDir = path.join(process.cwd(), 'private', 'finder-cache'),
  apiKey = process.env.HUNTER_API_KEY,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    return { status: 'skipped_no_key', provider: 'hunter', maskedAddress: null, rawAddress: null, confidence: null, sources: [], creditsUsed: 0, cached: false };
  }

  const key = cacheKey('hunter', name, domain);
  const cachePath = path.join(cacheDir, `hunter_${key}.json`);
  try {
    const cached = JSON.parse(await fs.readFile(cachePath, 'utf8'));
    return { ...cached, creditsUsed: 0, cached: true };
  } catch {}

  const parts = String(name || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ') || '';

  const url = `https://api.hunter.io/v2/email-finder?domain=${encodeURIComponent(domain)}&first_name=${encodeURIComponent(firstName)}&last_name=${encodeURIComponent(lastName)}&api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetchImpl(url);
  if (!res.ok) {
    const out = { status: 'error', provider: 'hunter', maskedAddress: null, rawAddress: null, confidence: null, sources: [], creditsUsed: 0, cached: false };
    return out;
  }

  const json = await res.json();
  const email = json?.data?.email || null;
  const score = typeof json?.data?.score === 'number' ? json.data.score : null;
  const sources = (json?.data?.sources || []).map((s) => s.uri).filter(Boolean).slice(0, 5);
  const out = {
    status: email ? 'found' : 'not_found',
    provider: 'hunter',
    maskedAddress: email ? maskEmail(email) : null,
    rawAddress: email,
    confidence: score,
    sources,
    creditsUsed: email ? 1 : 0,
    cached: false,
  };

  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(out, null, 2));
  return out;
}
