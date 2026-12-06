/**
 * Leave-one-out pattern accuracy evaluator + dataset format prior distribution.
 */

import { cleanToken } from './email-intel.js';

export const FORMAT_ORDER = [
  'first',
  'first.last',
  'flast',
  'f.last',
  'firstl',
  'first_last',
  'last',
];

/**
 * Infer pattern format from a raw or structured personal address + optional person name.
 */
export function inferPersonalPattern(localPart, personName = '') {
  const local = String(localPart || '').toLowerCase().trim();
  if (!local) return null;
  if (local.includes('.')) {
    const [a] = local.split('.');
    return a.length === 1 ? 'f.last' : 'first.last';
  }
  if (local.includes('_')) return 'first_last';

  if (personName) {
    const parts = personName.trim().split(/\s+/).map(cleanToken).filter(Boolean);
    if (parts.length >= 2) {
      const first = parts[0];
      const last = parts[parts.length - 1];
      if (local === first) return 'first';
      if (local === `${first[0]}${last}`) return 'flast';
      if (local === `${first}${last[0]}`) return 'firstl';
      if (local === last) return 'last';
    }
  }
  return 'first';
}

/**
 * Compute prior format distribution from published personal addresses.
 * @param {Array<{ patternHint: string, type?: string }>} publicEmails
 */
export function computeDatasetPrior(publicEmails = []) {
  const counts = {};
  for (const fmt of FORMAT_ORDER) counts[fmt] = 0;

  let total = 0;
  for (const entry of publicEmails) {
    if (entry.type === 'role' || entry.patternHint === 'generic') continue;
    const fmt = FORMAT_ORDER.includes(entry.patternHint) ? entry.patternHint : 'first';
    counts[fmt] = (counts[fmt] || 0) + 1;
    total++;
  }

  // Default informative prior when dataset has few multi-format personal emails
  const sorted = Object.entries(counts)
    .map(([format, count]) => ({
      format,
      count,
      share: total > 0 ? Number((count / total).toFixed(4)) : 0,
    }))
    .sort((a, b) => b.count - a.count || FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format));

  return {
    totalPublishedPersonal: total,
    bestPriorFormat: total > 0 ? sorted[0].format : 'first',
    distribution: sorted,
  };
}

/**
 * Leave-one-out evaluation on domains with >= 2 published personal addresses.
 * Predicts one address's format from the majority format of the remaining addresses on the domain
 * (breaking ties with dataset prior).
 *
 * @param {Array<{ domain: string, patternHint: string, maskedEmail?: string }>} personalEntries
 */
export function evaluateLeaveOneOut(personalEntries = []) {
  const prior = computeDatasetPrior(personalEntries);
  const byDomain = new Map();

  for (const item of personalEntries) {
    if (!item.domain || !item.patternHint || item.patternHint === 'generic') continue;
    if (!byDomain.has(item.domain)) byDomain.set(item.domain, []);
    byDomain.get(item.domain).push(item);
  }

  let domainsTested = 0;
  let totalCases = 0;
  let hits = 0;
  const details = [];

  for (const [domain, items] of byDomain.entries()) {
    if (items.length < 2) continue;
    domainsTested++;
    for (let i = 0; i < items.length; i++) {
      const heldOut = items[i];
      const train = items.filter((_, idx) => idx !== i);
      const tally = {};
      for (const tr of train) {
        tally[tr.patternHint] = (tally[tr.patternHint] || 0) + 1;
      }
      const predicted = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || prior.bestPriorFormat;
      const hit = predicted === heldOut.patternHint;
      totalCases++;
      if (hit) hits++;
      details.push({
        domain,
        actual: heldOut.patternHint,
        predicted,
        hit,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    domainsTested,
    n: totalCases,
    hits,
    hitRate: totalCases > 0 ? Number((hits / totalCases).toFixed(4)) : null,
    note:
      totalCases === 0
        ? 'No domains with >=2 distinct personal emails published on official pages; falling back to dataset prior.'
        : `Leave-one-out accuracy across ${domainsTested} domain(s) with >=2 published personal addresses.`,
    prior,
    details,
  };
}
