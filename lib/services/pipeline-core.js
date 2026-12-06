import crypto from 'node:crypto';

/**
 * Normalize text: lowercase, strip diacritics, collapse whitespace.
 * @param {string} str
 * @returns {string}
 */
export function normalizeText(str = '') {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SECOND_LEVEL_TLDS = new Set(['co.in', 'org.in', 'net.in', 'ac.in', 'gov.in', 'co.uk', 'com.au']);

/**
 * Extract normalized registrable domain from a URL or hostname.
 * @param {string} input
 * @returns {string|null}
 */
export function normalizeRegistrableDomain(input = '') {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let host = raw;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    host = u.hostname;
  } catch {
    host = raw.split('/')[0];
  }
  host = host.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  if (!host || !host.includes('.')) return null;

  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (SECOND_LEVEL_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

/**
 * Stable startup ID = normalized registrable domain.
 */
export function stableStartupId(domainOrUrl) {
  return normalizeRegistrableDomain(domainOrUrl);
}

/**
 * Stable founder ID = startupId + ":" + normalized full name (slug-safe).
 */
export function stableFounderId(startupId, fullName) {
  const dom = normalizeRegistrableDomain(startupId) || normalizeText(startupId);
  const namePart = normalizeText(fullName)
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
  return `${dom}:${namePart}`;
}

export function hashContent(str = '') {
  return crypto.createHash('sha256').update(String(str || '')).digest('hex');
}

export function isWithinTtl(verifiedAt, ttlDays, now = new Date(), force = false) {
  if (force || !verifiedAt) return false;
  const ts = new Date(verifiedAt).getTime();
  if (Number.isNaN(ts)) return false;
  const ageMs = now.getTime() - ts;
  return ageMs >= 0 && ageMs < ttlDays * 24 * 60 * 60 * 1000;
}

/**
 * Build deterministic fact key = (entityId, factType, normalized text or sourceUrl).
 */
export function factKey(entityId, factType, fact) {
  const anchor = normalizeText(fact?.text || '') || String(fact?.sourceUrl || '').toLowerCase();
  return `${entityId}|${factType}|${anchor}`;
}

/**
 * Fact-level upsert:
 * - Merges new facts into existing array without duplicates.
 * - If a fact with same (entityId, factType, sourceUrl) has conflicting text, keeps BOTH and marks status="conflict".
 * - If an old fact's source is no longer observed during a full refresh, marks status="stale" (never deletes).
 */
export function upsertFactList(
  existingFacts = [],
  incomingFacts = [],
  { entityId, factType, runId, nowIso = new Date().toISOString(), markMissingStale = false, force = false }
) {
  const out = existingFacts.map((f) => ({ ...f }));
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  let conflicts = 0;
  let stale = 0;

  const incomingKeySet = new Set();

  for (const inc of incomingFacts) {
    if (!inc?.text || !inc?.sourceUrl) continue;
    const normIncText = normalizeText(inc.text);
    const key = factKey(entityId, factType, inc);
    incomingKeySet.add(key);

    const exactIdx = out.findIndex((e) => factKey(entityId, factType, e) === key);
    if (exactIdx >= 0) {
      const prev = out[exactIdx];
      const sameSemantics =
        prev.text === inc.text &&
        prev.sourceUrl === inc.sourceUrl &&
        prev.confidence === inc.confidence &&
        prev.status === 'active' &&
        Boolean(prev.firstSeenAt) &&
        Boolean(prev.verifiedAt);

      if (sameSemantics && !force) {
        unchanged++;
        continue;
      }

      out[exactIdx] = {
        ...prev,
        ...inc,
        firstSeenAt: prev.firstSeenAt || nowIso,
        lastSeenAt: nowIso,
        verifiedAt: nowIso,
        runId: runId || prev.runId,
        status: prev.status === 'conflict' ? 'conflict' : 'active',
      };
      if (sameSemantics && force) {
        unchanged++;
      } else {
        updated++;
      }
      continue;
    }

    // Check if same entity+factType+sourceUrl exists with DIFFERENT text -> conflict
    const sameSourceIdx = out.findIndex(
      (e) =>
        String(e.sourceUrl || '').toLowerCase() === String(inc.sourceUrl).toLowerCase() &&
        normalizeText(e.text) !== normIncText &&
        factType === 'whatTheyBuild' // single-valued fact type conflict check
    );

    if (sameSourceIdx >= 0) {
      out[sameSourceIdx] = {
        ...out[sameSourceIdx],
        status: 'conflict',
        lastSeenAt: nowIso,
      };
      out.push({
        ...inc,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        verifiedAt: nowIso,
        runId,
        status: 'conflict',
      });
      conflicts++;
    } else {
      out.push({
        ...inc,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        verifiedAt: nowIso,
        runId,
        status: 'active',
      });
      added++;
    }
  }

  if (markMissingStale) {
    for (let i = 0; i < out.length; i++) {
      const k = factKey(entityId, factType, out[i]);
      if (!incomingKeySet.has(k) && out[i].status !== 'stale') {
        out[i] = { ...out[i], status: 'stale', lastSeenAt: out[i].lastSeenAt || nowIso };
        stale++;
      }
    }
  }

  return { facts: out, stats: { added, updated, unchanged, conflicts, stale } };
}
