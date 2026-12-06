import fs from 'node:fs/promises';
import path from 'node:path';
import {
  normalizeRegistrableDomain,
  isWithinTtl,
} from '../../../lib/services/pipeline-core.js';
import { maskEmail } from '../../../lib/services/email-intel.js';
import { PublicEmailSchema } from '../../../lib/schemas.js';
import { inferPersonalPattern } from '../../../lib/services/pattern-eval.js';
import {
  fetchCached,
  parseRobotsTxt,
  isPathAllowedByRobots,
  readJsonSafe,
  writeJsonIfChanged,
  sleep,
} from '../utils.mjs';

export const HARVEST_PATHS = [
  { path: '/privacy', pageType: 'privacy' },
  { path: '/privacy-policy', pageType: 'privacy' },
  { path: '/terms', pageType: 'terms' },
  { path: '/grievance', pageType: 'grievance' },
  { path: '/contact', pageType: 'contact' },
  { path: '/about', pageType: 'about' },
  { path: '/careers', pageType: 'careers' },
  { path: '/jobs', pageType: 'jobs' },
  { path: '/press', pageType: 'press' },
  { path: '/media', pageType: 'media' },
  { path: '/.well-known/security.txt', pageType: 'security' },
  { path: '/humans.txt', pageType: 'humans' },
];

const ROLE_LOCAL_PARTS = new Set([
  'hello',
  'hi',
  'hey',
  'info',
  'contact',
  'support',
  'careers',
  'career',
  'jobs',
  'job',
  'team',
  'press',
  'media',
  'founders',
  'founder',
  'privacy',
  'legal',
  'grievance',
  'grievances',
  'security',
  'dpo',
  'nodal',
  'compliance',
  'sales',
  'help',
  'admin',
  'office',
  'hr',
  'hiring',
  'talent',
  'recruit',
  'recruiting',
  'partnerships',
  'feedback',
  'billing',
  'accounts',
  'noreply',
  'no-reply',
]);

const PAGE_RANK = {
  grievance: 7,
  security: 6,
  humans: 6,
  about: 5,
  team: 5,
  careers: 4,
  jobs: 4,
  press: 4,
  media: 4,
  contact: 3,
  'contact-us': 3,
  privacy: 2,
  'privacy-policy': 2,
  terms: 1,
  home: 0,
};

function pagePriority(pageType = '') {
  const key = String(pageType || '').toLowerCase();
  if (key in PAGE_RANK) return PAGE_RANK[key];
  if (key.includes('grievance')) return 7;
  if (key.includes('contact')) return 3;
  if (key.includes('privacy')) return 2;
  if (key.includes('term')) return 1;
  return 2;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function stripTags(html = '') {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ');
}

function classifyLocalPattern(local) {
  if (local.includes('.')) {
    const parts = local.split('.');
    return parts[0].length === 1 ? 'f.last' : 'first.last';
  }
  if (local.includes('_')) return 'first_last';
  return 'first';
}

function detectGrievanceContext(plainText, email) {
  const idx = plainText.toLowerCase().indexOf(email.toLowerCase());
  if (idx === -1) return {};
  const windowText = plainText.slice(Math.max(0, idx - 260), idx + 120);
  const roleMatch = windowText.match(
    /(Grievance\s+Officer|Nodal\s+Officer|Data\s+Protection\s+Officer|Compliance\s+Officer)/i
  );
  if (!roleMatch) return {};
  const personRole = roleMatch[1].replace(/\s+/g, ' ').trim();
  const afterRole = windowText.slice(windowText.toLowerCase().indexOf(personRole.toLowerCase()) + personRole.length);
  const nameMatch = afterRole.match(/(?:[:\-\s]+|is\s+|Name[:\s]+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})/);
  let personName = nameMatch?.[1]?.trim();
  if (personName) {
    personName = personName.replace(/\s+(Email|Phone|Address|Contact|Designation|At)$/i, '').trim();
    if (
      /^(Email|Address|Contact|Phone|India|The Company|Designation|Grievance|Officer)/i.test(personName) ||
      personName.split(/\s+/).length < 2
    ) {
      personName = undefined;
    }
  }
  return {
    personRole,
    ...(personName ? { personName } : {}),
  };
}

/**
 * Extract on-domain public addresses from HTML/text and separate personal vs role channels.
 */
export function extractHarvestFromPage({ htmlOrText = '', domain, pageUrl, pageType = 'home' }) {
  const textStr = String(htmlOrText || '');
  const normDomain = normalizeRegistrableDomain(domain);
  if (!textStr || !normDomain) return [];

  const plainText = stripTags(textStr);
  const candidates = [];

  // 1. Extract mailto: links first
  const mailtoRe = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let m;
  while ((m = mailtoRe.exec(textStr)) !== null) {
    candidates.push(m[1].toLowerCase());
  }
  // 2. Extract visible text matches
  const visibleMatches = plainText.match(EMAIL_REGEX) || [];
  for (const raw of visibleMatches) {
    candidates.push(raw.toLowerCase());
  }
  // 3. Fallback raw matches (handles security.txt/humans.txt or inline attributes)
  const rawMatches = textStr.match(EMAIL_REGEX) || [];
  for (const raw of rawMatches) {
    candidates.push(raw.toLowerCase());
  }

  const seen = new Set();
  const results = [];

  for (const rawEmail of candidates) {
    if (seen.has(rawEmail)) continue;
    if (/\.(png|jpg|jpeg|svg|webp|gif|css|js|woff2?)$/i.test(rawEmail)) continue;
    const [local, host] = rawEmail.split('@');
    if (!local || !host) continue;
    if (normalizeRegistrableDomain(host) !== normDomain) continue;
    if (/^\d+x\d+/.test(local) || local.includes('example')) continue;
    seen.add(rawEmail);

    const maskedEmail = maskEmail(rawEmail);
    const grievanceInfo = detectGrievanceContext(plainText, rawEmail);
    const isRole = ROLE_LOCAL_PARTS.has(local) || (/^(grievance|nodal|privacy|dpo)/.test(local) && !grievanceInfo.personName);

    let inferredPattern = null;
    if (!isRole && grievanceInfo.personName) {
      inferredPattern = inferPersonalPattern(local, grievanceInfo.personName);
    }

    const patternHint = isRole
      ? 'generic'
      : inferredPattern || classifyLocalPattern(local);

    const roleOrContext = isRole
      ? `Public ${local} channel (${pageType})`
      : grievanceInfo.personRole
        ? `${grievanceInfo.personRole}${grievanceInfo.personName ? ` — ${grievanceInfo.personName}` : ''}`
        : `Published team/employee email (${pageType})`;

    const publicEntry = PublicEmailSchema.parse({
      domain: normDomain,
      maskedEmail,
      type: isRole ? 'role' : 'personal',
      patternHint,
      pageType,
      roleOrContext,
      ...(grievanceInfo.personName ? { personName: grievanceInfo.personName } : {}),
      ...(grievanceInfo.personRole ? { personRole: grievanceInfo.personRole } : {}),
      sourceUrl: pageUrl,
    });

    results.push({
      rawEmail,
      publicEntry,
    });
  }

  return results;
}

export function extractSitemapTargetPaths(sitemapXml = '', domain) {
  const normDomain = normalizeRegistrableDomain(domain);
  if (!sitemapXml || !normDomain) return [];
  const locs = [...String(sitemapXml).matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi)].map((x) => x[1].trim());
  const relevant = [];
  for (const urlStr of locs) {
    try {
      const u = new URL(urlStr);
      if (normalizeRegistrableDomain(u.hostname) !== normDomain) continue;
      if (/\/(privacy|terms|grievance|contact|about|careers|jobs|press|media|team|legal|security)/i.test(u.pathname)) {
        relevant.push({
          path: u.pathname,
          pageType: u.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || 'sitemap',
          url: urlStr,
        });
      }
    } catch {}
    if (relevant.length >= 6) break;
  }
  return relevant;
}

export const harvestStage = {
  name: 'harvest',
  ttlDays: 30,

  async run(ctx) {
    const { dataDir, rawDir, privateDir, flags, nowIso } = ctx;
    const now = new Date(nowIso);
    const harvestCacheDir = path.join(rawDir, 'harvest');
    const pagesDir = path.join(rawDir, 'pages');
    const publicPath = path.join(dataDir, 'public-emails.json');
    const rawPrivatePath = path.join(privateDir, 'harvest-raw.json');

    const startups = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
    const existingPublic = (await readJsonSafe(publicPath, [])) || [];
    const existingRawPrivate = (await readJsonSafe(rawPrivatePath, [])) || [];

    const dedupeMap = new Map();
    const rawMap = new Map();
    for (const pe of existingPublic) {
      const dom = normalizeRegistrableDomain(pe.domain);
      if (!dom) continue;
      const normalized = PublicEmailSchema.parse({
        ...pe,
        domain: dom,
        type: pe.type || (pe.patternHint === 'generic' ? 'role' : 'personal'),
        pageType: pe.pageType || 'home',
      });
      const key = `${normalized.domain}|${normalized.maskedEmail}|${normalized.type}`;
      dedupeMap.set(key, normalized);
    }
    for (const r of existingRawPrivate) {
      if (r.rawEmail) rawMap.set(r.rawEmail.toLowerCase(), r);
    }

    let added = 0;
    let updated = 0;
    let unchanged = 0;
    const stale = 0;
    let failed = 0;

    // Normalize any legacy records that lacked type/pageType
    for (const prev of existingPublic) {
      if (!prev.type || !prev.pageType) updated++;
    }

    const domains = [...new Set(startups.map((s) => normalizeRegistrableDomain(s.domain || s.website)).filter(Boolean))];
    const targetDomains = domains.filter((d) => !flags.only || d === flags.only);

    async function processDomain(domain) {
      try {
        const origin = `https://${domain}`;
        const robotsRec = await fetchCached(`robots_${domain}`, `${origin}/robots.txt`, {
          cacheDir: harvestCacheDir,
          ttlDays: harvestStage.ttlDays,
          offline: flags.offline,
          force: flags.force,
          dryRun: flags.dryRun,
          timeoutMs: 2500,
          now,
        });
        const parsedRobots = robotsRec.ok ? parseRobotsTxt(robotsRec.text) : parseRobotsTxt('');

        // Inspect cached homepage + sitemap if present
        const homeCache = await readJsonSafe(path.join(pagesDir, `home_${domain}.json`), null);
        const smCache = await readJsonSafe(path.join(pagesDir, `sm_${domain}.json`), null);

        const pagesToParse = [];
        if (homeCache?.ok && homeCache.text) {
          pagesToParse.push({ text: homeCache.text, url: homeCache.finalUrl || `${origin}/`, pageType: 'home' });
        }

        const sitemapPaths = smCache?.ok ? extractSitemapTargetPaths(smCache.text, domain) : [];
        const targets = [...HARVEST_PATHS];
        for (const st of sitemapPaths) {
          if (!targets.some((t) => t.path === st.path)) {
            targets.push({ path: st.path, pageType: st.pageType });
          }
        }

        for (const t of targets) {
          if (!isPathAllowedByRobots(t.path, parsedRobots)) continue;
          const targetUrl = `${origin}${t.path}`;
          const rec = await fetchCached(`harvest_${domain}_${t.path}`, targetUrl, {
            cacheDir: harvestCacheDir,
            ttlDays: harvestStage.ttlDays,
            offline: flags.offline,
            force: flags.force,
            dryRun: flags.dryRun,
            timeoutMs: 2500,
            now,
          });
          if (rec.ok && rec.text) {
            pagesToParse.push({ text: rec.text, url: rec.finalUrl || targetUrl, pageType: t.pageType });
          }
          if (!flags.offline && !rec.fromCache) {
            await sleep(parsedRobots.crawlDelayMs || 350);
          }
        }

        let domainChanged = false;
        for (const pg of pagesToParse) {
          const hits = extractHarvestFromPage({
            htmlOrText: pg.text,
            domain,
            pageUrl: pg.url,
            pageType: pg.pageType,
          });
          for (const hit of hits) {
            const key = `${hit.publicEntry.domain}|${hit.publicEntry.maskedEmail}|${hit.publicEntry.type}`;
            const prev = dedupeMap.get(key);
            const hasDirtyPrevName = Boolean(
              prev?.personName && /\b(Designation|The Company|Email)\b/i.test(prev.personName)
            );
            const isBetterPage = prev && pagePriority(hit.publicEntry.pageType) > pagePriority(prev.pageType);
            const isBetterPerson = prev && hit.publicEntry.personName && !prev.personName;
            const isCleanUpgrade = prev && hit.publicEntry.personName && hasDirtyPrevName && prev.personName !== hit.publicEntry.personName;
            const isDirtyRemoval = prev && !hit.publicEntry.personName && hasDirtyPrevName;
            const isBetterPattern = prev && prev.patternHint === 'first' && hit.publicEntry.patternHint !== 'first';

            if (!prev) {
              dedupeMap.set(key, hit.publicEntry);
              added++;
              domainChanged = true;
            } else if (isBetterPage || isBetterPerson || isCleanUpgrade || isDirtyRemoval || isBetterPattern) {
              const cleanedPrev = { ...prev };
              if (isDirtyRemoval) delete cleanedPrev.personName;
              const nextMerged = {
                ...cleanedPrev,
                ...hit.publicEntry,
                pageType: isBetterPage ? hit.publicEntry.pageType : prev.pageType,
                sourceUrl: isBetterPage ? hit.publicEntry.sourceUrl : prev.sourceUrl,
                roleOrContext: isBetterPage || isBetterPerson || isCleanUpgrade ? hit.publicEntry.roleOrContext : prev.roleOrContext,
                ...(prev.personName && !isDirtyRemoval && !isCleanUpgrade ? { personName: prev.personName } : {}),
                ...(prev.personRole && !hit.publicEntry.personRole ? { personRole: prev.personRole } : {}),
              };
              if (JSON.stringify(nextMerged) !== JSON.stringify(prev)) {
                dedupeMap.set(key, nextMerged);
                updated++;
                domainChanged = true;
              }
            }
            if (!rawMap.has(hit.rawEmail)) {
              rawMap.set(hit.rawEmail, {
                domain,
                rawEmail: hit.rawEmail,
                type: hit.publicEntry.type,
                pageType: hit.publicEntry.pageType,
                sourceUrl: hit.publicEntry.sourceUrl,
                personName: hit.publicEntry.personName || null,
                personRole: hit.publicEntry.personRole || null,
                harvestedAt: nowIso,
              });
            }
          }
        }

        if (!domainChanged) unchanged++;
      } catch (err) {
        failed++;
        ctx.errors.push(`harvest(${domain}): ${err.message}`);
      }
    }

    // Run up to 10 distinct hosts concurrently while preserving sequential per-host crawl delay
    const BATCH_SIZE = 10;
    for (let i = 0; i < targetDomains.length; i += BATCH_SIZE) {
      const slice = targetDomains.slice(i, i + BATCH_SIZE);
      await Promise.all(slice.map((d) => processDomain(d)));
    }

    const nextPublic = [...dedupeMap.values()];
    if (added > 0 || updated > 0) {
      await writeJsonIfChanged(publicPath, nextPublic, { dryRun: flags.dryRun });
    }
    if (!flags.dryRun && rawMap.size > 0) {
      await fs.mkdir(privateDir, { recursive: true });
      await writeJsonIfChanged(rawPrivatePath, [...rawMap.values()], { dryRun: flags.dryRun });
    }

    return { added, updated, unchanged, stale, failed };
  },
};
