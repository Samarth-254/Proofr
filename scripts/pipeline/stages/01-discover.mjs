import fs from 'node:fs/promises';
import path from 'node:path';
import {
  stableStartupId,
  normalizeRegistrableDomain,
  isWithinTtl,
} from '../../../lib/services/pipeline-core.js';
import { readJsonSafe, writeJsonIfChanged, USER_AGENT } from '../utils.mjs';

function mapCity(loc = '') {
  const s = loc.toLowerCase();
  if (s.includes('bengaluru') || s.includes('bangalore')) return 'Bengaluru';
  if (s.includes('delhi') || s.includes('gurugram') || s.includes('gurgaon') || s.includes('noida')) return 'Delhi-NCR';
  if (s.includes('mumbai') || s.includes('thane') || s.includes('navi mumbai')) return 'Mumbai';
  if (s.includes('hyderabad')) return 'Hyderabad';
  if (s.includes('pune')) return 'Pune';
  if (s.includes('chennai')) return 'Chennai';
  return 'Other-India';
}

function mapSector(industries = [], oneLiner = '') {
  const text = `${industries.join(' ')} ${oneLiner}`.toLowerCase();
  if (/\b(ai|llm|agent|machine learning|generative|voice ai|vision|copilot|nlp)\b/.test(text)) return 'AI';
  if (/\b(developer|devtools|api|sdk|database|infra|testing|ci\/cd|observability|cloud|open source)\b/.test(text)) return 'Devtools';
  if (/\b(fintech|payment|lending|credit|bank|wealth|insur|tax|gst|upi|accounting)\b/.test(text)) return 'Fintech';
  if (/\b(health|medical|clinic|pharma|diagnostic|patient|bio|wellness)\b/.test(text)) return 'Health';
  if (/\b(climate|ev|electric|solar|energy|carbon|battery|sustainab)\b/.test(text)) return 'Climate';
  if (/\b(hiring|recruit|talent|edtech|education|learning|upskill|career|interview)\b/.test(text)) return 'Hiring/Edtech';
  if (/\b(b2b|saas|enterprise|workflow|crm|erp|automation|compliance|hr|procurement|supply chain)\b/.test(text)) return 'B2B SaaS';
  return 'Consumer';
}

export const discoverStage = {
  name: 'discover',
  ttlDays: 30,

  async run(ctx) {
    const { rawDir, nowIso, runId, flags } = ctx;
    const now = new Date(nowIso);
    const ycRawPath = path.join(rawDir, 'yc-india.json');
    const candidatesPath = path.join(rawDir, 'candidates.json');

    const existingCandidates = (await readJsonSafe(candidatesPath, [])) || [];
    let ycIndia = (await readJsonSafe(ycRawPath, [])) || [];

    // Fetch live YC directory only when online AND (missing OR TTL expired OR --force)
    let ycMtime = null;
    try {
      const stat = await fs.stat(ycRawPath);
      ycMtime = stat.mtime.toISOString();
    } catch {}

    const needsNetworkFetch =
      !flags.offline && (ycIndia.length === 0 || !isWithinTtl(ycMtime, this.ttlDays, now, flags.force));

    if (needsNetworkFetch) {
      const res = await fetch('https://yc-oss.github.io/api/companies/all.json', {
        headers: { 'User-Agent': USER_AGENT },
      });
      if (!res.ok) throw new Error(`YC directory fetch failed: HTTP ${res.status}`);
      const allYc = await res.json();
      ycIndia = allYc.filter(
        (c) =>
          (c.regions || []).some((x) => /india/i.test(x)) ||
          /bengaluru|bangalore|mumbai|delhi|gurugram|gurgaon|hyderabad|pune|chennai|noida/i.test(
            c.all_locations || ''
          )
      );
      await writeJsonIfChanged(ycRawPath, ycIndia, { dryRun: flags.dryRun });
    }

    const existingByDomain = new Map();
    for (const c of existingCandidates) {
      const dom = normalizeRegistrableDomain(c.domain || c.website);
      if (dom && !existingByDomain.has(dom)) existingByDomain.set(dom, c);
    }

    // Check YC candidates and normalize stable domain IDs across existing candidates
    const nextMap = new Map();
    let added = 0;
    let updated = 0;
    let unchanged = 0;
    const stale = 0;
    const failed = 0;

    for (const prev of existingCandidates) {
      const dom = normalizeRegistrableDomain(prev.domain || prev.website);
      if (!dom) continue;
      if (flags.only && dom !== flags.only) {
        nextMap.set(dom, prev);
        continue;
      }

      const stableId = stableStartupId(dom);
      const alreadyNormalized =
        prev.id === stableId && prev.domain === dom && prev.verifiedAt && isWithinTtl(prev.verifiedAt, this.ttlDays, now, flags.force);

      if (alreadyNormalized) {
        nextMap.set(dom, prev);
        unchanged++;
      } else {
        const nextCand = {
          ...prev,
          id: stableId,
          domain: dom,
          legacyId: prev.legacyId || (prev.id !== stableId ? prev.id : undefined),
          firstSeenAt: prev.firstSeenAt || nowIso,
          lastSeenAt: nowIso,
          verifiedAt: nowIso,
          runId,
        };
        if (!nextCand.legacyId) delete nextCand.legacyId;
        nextMap.set(dom, nextCand);
        updated++;
      }
    }

    // Merge any brand-new YC India entries only if online OR no candidates existed yet
    if (needsNetworkFetch || existingCandidates.length === 0) {
      for (const c of ycIndia) {
        const dom = normalizeRegistrableDomain(c.website);
        if (!dom) continue;
        if (flags.only && dom !== flags.only) continue;
        if (nextMap.has(dom)) continue;

        const city = mapCity(c.all_locations || '');
        const sector = mapSector(c.industries || [], c.one_liner || '');
        const statusLower = (c.status || '').toLowerCase();
        let status = 'pool';
        let rejectReason;
        if (statusLower === 'inactive') {
          status = 'rejected';
          rejectReason = 'Company marked Inactive in YC directory';
        } else if (statusLower === 'acquired') {
          status = 'rejected';
          rejectReason = 'Company acquired; no longer independent founder-led startup';
        } else if (city === 'Other-India') {
          status = 'rejected';
          rejectReason = `Outside target 6-city mix (${c.all_locations || 'unspecified'})`;
        } else if (!c.one_liner || c.one_liner.trim().length < 10) {
          status = 'rejected';
          rejectReason = 'Insufficient public product description';
        }

        nextMap.set(dom, {
          id: stableStartupId(dom),
          slug: c.slug,
          name: c.name,
          domain: dom,
          website: c.website.startsWith('http') ? c.website : `https://${c.website}`,
          sector,
          city,
          batch: c.batch || null,
          ycStatus: c.status || null,
          oneLiner: c.one_liner || '',
          teamSize: c.team_size || null,
          isHiring: Boolean(c.isHiring),
          sourceUrl: c.url || `https://www.ycombinator.com/companies/${c.slug}`,
          sourceType: 'yc-directory',
          status,
          ...(rejectReason ? { rejectReason } : {}),
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          verifiedAt: nowIso,
          runId,
        });
        added++;
      }
    }

    const nextList = [...nextMap.values()];
    if (added > 0 || updated > 0) {
      await writeJsonIfChanged(candidatesPath, nextList, { dryRun: flags.dryRun });
    }

    return { added, updated, unchanged, stale, failed };
  },
};
