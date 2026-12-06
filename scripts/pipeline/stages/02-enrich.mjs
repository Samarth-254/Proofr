import path from 'node:path';
import {
  stableStartupId,
  stableFounderId,
  normalizeRegistrableDomain,
  normalizeText,
  isWithinTtl,
  upsertFactList,
} from '../../../lib/services/pipeline-core.js';
import { parseStructuredFounderBio, decodeHtml } from '../../../lib/services/bio-parser.js';
import { StartupSchema, FounderSchema } from '../../../lib/schemas.js';
import { fetchCached, readJsonSafe, writeJsonIfChanged } from '../utils.mjs';

const FACT_TTL_DAYS = 30;
const HOOKS_TTL_DAYS = 7;
const ROLES_TTL_DAYS = 3;

function normalizeIsoDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isEntryLevelJob(title = '', minExperience = '') {
  const t = `${title} ${minExperience}`.toLowerCase();
  return /\b(intern|fresher|new grads?\s*ok|new grad|graduate|junior|trainee|apprentice|entry[- ]level|0[-–]2\s*years?|0[-–]1\s*years?|any\s*\(new grads ok\))\b/i.test(t);
}

export const enrichStage = {
  name: 'enrich',
  ttlDays: 7,

  async run(ctx) {
    const { dataDir, rawDir, nowIso, runId, flags } = ctx;
    const now = new Date(nowIso);
    const pagesDir = path.join(rawDir, 'pages');

    const candidatesPath = path.join(rawDir, 'candidates.json');
    const startupsPath = path.join(dataDir, 'startups.json');
    const foundersPath = path.join(dataDir, 'founders.json');

    const candidates = (await readJsonSafe(candidatesPath, [])) || [];
    const existingStartups = (await readJsonSafe(startupsPath, [])) || [];
    const existingFounders = (await readJsonSafe(foundersPath, [])) || [];

    // Build lookup maps supporting migration from legacy slug IDs -> stable domain IDs
    const prevStartupByDomain = new Map();
    const prevStartupByLegacyId = new Map();
    for (const s of existingStartups) {
      const dom = normalizeRegistrableDomain(s.domain || s.website);
      if (dom) prevStartupByDomain.set(dom, s);
      if (s.id) prevStartupByLegacyId.set(s.id, s);
    }

    const prevFoundersByDomain = new Map();
    for (const f of existingFounders) {
      const parent = prevStartupByLegacyId.get(f.startupId) || existingStartups.find((s) => s.id === f.startupId);
      const dom = normalizeRegistrableDomain(parent?.domain || f.startupId.split(':')[0]);
      if (!dom) continue;
      if (!prevFoundersByDomain.has(dom)) prevFoundersByDomain.set(dom, []);
      prevFoundersByDomain.get(dom).push(f);
    }

    const candByDomain = new Map();
    for (const c of candidates) {
      const dom = normalizeRegistrableDomain(c.domain || c.website);
      if (dom) candByDomain.set(dom, c);
    }

    const targetDomains = [...new Set([
      ...existingStartups.map((s) => normalizeRegistrableDomain(s.domain || s.website)),
      ...candidates.filter((c) => c.status === 'shortlisted').map((c) => normalizeRegistrableDomain(c.domain || c.website)),
    ].filter(Boolean))];

    const nextStartupsMap = new Map();
    const nextFoundersMap = new Map();
    // Seed map with existing entries keyed by normalized IDs first if --only leaves others untouched
    if (flags.only) {
      for (const s of existingStartups) {
        const dom = normalizeRegistrableDomain(s.domain || s.website);
        if (dom && dom !== flags.only) {
          nextStartupsMap.set(s.id, s);
        }
      }
      for (const f of existingFounders) {
        const dom = normalizeRegistrableDomain(f.startupId);
        const parent = prevStartupByLegacyId.get(f.startupId);
        const fDom = dom || normalizeRegistrableDomain(parent?.domain);
        if (fDom && fDom !== flags.only) {
          nextFoundersMap.set(f.id, f);
        }
      }
    }

    let added = 0;
    let updated = 0;
    let unchanged = 0;
    let stale = 0;
    let failed = 0;

    for (const domain of targetDomains) {
      if (flags.only && domain !== flags.only) continue;

      const sId = stableStartupId(domain);
      const prevStartup = prevStartupByDomain.get(domain) || null;
      const cand = candByDomain.get(domain) || null;
      const prevFounders = prevFoundersByDomain.get(domain) || [];

      const startupTtlValid =
        prevStartup &&
        prevStartup.id === sId &&
        prevStartup.domain === domain &&
        isWithinTtl(prevStartup.verifiedAt, ROLES_TTL_DAYS, now, flags.force) &&
        isWithinTtl(prevStartup.whatTheyBuild?.verifiedAt, FACT_TTL_DAYS, now, flags.force);

      const foundersTtlValid =
        prevFounders.length > 0 &&
        prevFounders.every(
          (f) =>
            f.id === stableFounderId(sId, f.name) &&
            f.startupId === sId &&
            isWithinTtl(f.verifiedAt, HOOKS_TTL_DAYS, now, flags.force)
        );

      if (startupTtlValid && foundersTtlValid) {
        nextStartupsMap.set(sId, prevStartup);
        for (const f of prevFounders) nextFoundersMap.set(f.id, f);
        unchanged += 1 + prevFounders.length;
        continue;
      }

      try {
        const slug = cand?.slug || (prevStartup?.discoveredFrom || '').split('/').filter(Boolean).pop() || '';
        const ycUrl = cand?.sourceUrl || prevStartup?.discoveredFrom || `https://www.ycombinator.com/companies/${slug}`;

        const ycPage = slug
          ? await fetchCached(`yc_${slug}`, ycUrl, {
              cacheDir: pagesDir,
              ttlDays: this.ttlDays,
              offline: flags.offline,
              force: flags.force,
              dryRun: flags.dryRun,
              now,
            })
          : { ok: false, text: '' };

        let ycProps = null;
        if (ycPage.ok && ycPage.text) {
          const m = ycPage.text.match(/data-page="([^"]+)"/);
          if (m) {
            try {
              ycProps = JSON.parse(m[1].replace(/&quot;/g, '"')).props;
            } catch {}
          }
        }

        // Pull YC founders + refresh bio facts when available, otherwise preserve existing structured facts
        const ycFounders = ycProps?.company?.founders || [];
        const matchedPrevFounders = new Set();
        const refreshedFounderIds = [];

        const founderSources = prevFounders.length > 0
          ? prevFounders.map((pf) => {
              const ycf = ycFounders.find((y) => normalizeText(y.full_name) === normalizeText(pf.name));
              return { prev: pf, yc: ycf };
            })
          : ycFounders.map((ycf) => ({ prev: null, yc: ycf }));

        for (const { prev, yc } of founderSources) {
          const fName = (prev?.name || yc?.full_name || '').trim();
          if (!fName) continue;
          const fId = stableFounderId(sId, fName);
          if (prev) matchedPrevFounders.add(prev.id);

          let incomingEdu = prev?.education || [];
          let incomingPast = prev?.pastCompanies || [];
          let incomingExits = prev?.priorExits || [];
          let incomingBios = prev?.bioFacts || [];

          if (yc?.founder_bio) {
            const parsed = parseStructuredFounderBio(yc.founder_bio, ycUrl, fName);
            if (parsed.education.length > 0) incomingEdu = parsed.education;
            if (parsed.pastCompanies.length > 0) incomingPast = parsed.pastCompanies;
            if (parsed.priorExits.length > 0) incomingExits = parsed.priorExits;
            if (parsed.bioFacts.length > 0) incomingBios = parsed.bioFacts;
          }

          const eduRes = upsertFactList(prev?.education || [], incomingEdu, {
            entityId: fId,
            factType: 'education',
            runId,
            nowIso,
            markMissingStale: Boolean(yc?.founder_bio),
            force: flags.force,
          });
          const pastRes = upsertFactList(prev?.pastCompanies || [], incomingPast, {
            entityId: fId,
            factType: 'pastCompanies',
            runId,
            nowIso,
            markMissingStale: Boolean(yc?.founder_bio),
            force: flags.force,
          });
          const exitRes = upsertFactList(prev?.priorExits || [], incomingExits, {
            entityId: fId,
            factType: 'priorExits',
            runId,
            nowIso,
            markMissingStale: Boolean(yc?.founder_bio),
            force: flags.force,
          });
          const bioRes = upsertFactList(prev?.bioFacts || [], incomingBios, {
            entityId: fId,
            factType: 'bioFacts',
            runId,
            nowIso,
            markMissingStale: Boolean(yc?.founder_bio),
            force: flags.force,
          });

          stale += eduRes.stats.stale + pastRes.stats.stale + exitRes.stats.stale + bioRes.stats.stale;

          const normalizedHooks = (prev?.publicHooks || []).filter(
            (h) => normalizeIsoDate(h.publishedAt) && h.title && h.sourceUrl
          );

          const xUrl = yc?.twitter_url && yc.twitter_url.startsWith('http') ? yc.twitter_url : prev?.contactChannels?.xUrl;
          const xHandle = xUrl ? `@${xUrl.split('/').filter(Boolean).pop()}` : prev?.contactChannels?.xHandle;

          const founderObj = FounderSchema.parse({
            id: fId,
            startupId: sId,
            name: fName,
            role: decodeHtml(yc?.title || prev?.role || 'Co-Founder').trim(),
            education: eduRes.facts,
            pastCompanies: pastRes.facts,
            priorExits: exitRes.facts,
            bioFacts: bioRes.facts,
            publicHooks: normalizedHooks,
            contactChannels: {
              officialContactUrl: prev?.contactChannels?.officialContactUrl || `https://${domain}/`,
              ...(prev?.contactChannels?.careersUrl ? { careersUrl: prev.contactChannels.careersUrl } : {}),
              ...(xHandle ? { xHandle } : {}),
              ...(xUrl ? { xUrl } : {}),
              ...(prev?.contactChannels?.githubUrl ? { githubUrl: prev.contactChannels.githubUrl } : {}),
            },
            firstSeenAt: prev?.firstSeenAt || nowIso,
            lastSeenAt: nowIso,
            verifiedAt: nowIso,
            runId,
            active: true,
          });

          nextFoundersMap.set(fId, founderObj);
          refreshedFounderIds.push(fId);
          if (!prev) added++;
          else updated++;
        }

        // Upsert startup
        if (!prevStartup && refreshedFounderIds.length === 0) continue;

        const baseWhat = prevStartup?.whatTheyBuild || {
          text: decodeHtml(ycProps?.company?.oneLiner || cand?.oneLiner || `${cand?.name || domain} platform`).slice(0, 350),
          sourceUrl: ycUrl,
          confidence: 'high',
        };
        const whatRes = upsertFactList(
          prevStartup?.whatTheyBuild ? [prevStartup.whatTheyBuild] : [],
          [baseWhat],
          {
            entityId: sId,
            factType: 'whatTheyBuild',
            runId,
            nowIso,
            force: flags.force,
          }
        );

        const stackRes = upsertFactList(
          prevStartup?.stackSignals || [],
          prevStartup?.stackSignals || [],
          {
            entityId: sId,
            factType: 'stackSignals',
            runId,
            nowIso,
            force: flags.force,
          }
        );

        let hiringSignal = prevStartup?.hiringSignal || {
          isHiring: Boolean(cand?.isHiring),
          roles: [],
        };
        if (Array.isArray(ycProps?.jobPostings) && ycProps.jobPostings.length > 0 && (!hiringSignal.roles || hiringSignal.roles.length === 0)) {
          hiringSignal = {
            ...hiringSignal,
            isHiring: true,
            roles: ycProps.jobPostings.slice(0, 8).map((j) => ({
              title: decodeHtml(j.title || 'Software Engineer').slice(0, 150),
              url: j.url ? `https://www.ycombinator.com${j.url}` : `${ycUrl}/jobs`,
              isInternFriendly: isEntryLevelJob(j.title || '', j.minExperience || ''),
            })),
            sourceUrl: `${ycUrl}/jobs`,
          };
        }

        const startupObj = StartupSchema.parse({
          id: sId,
          name: prevStartup?.name || cand?.name || domain,
          domain,
          website: prevStartup?.website || cand?.website || `https://${domain}`,
          whatTheyBuild: whatRes.facts[0],
          sector: prevStartup?.sector || cand?.sector || 'AI',
          stage: prevStartup?.stage || 'Seed',
          city: prevStartup?.city || cand?.city || 'Bengaluru',
          ...(prevStartup?.lastFunding
            ? {
                lastFunding: {
                  ...prevStartup.lastFunding,
                  firstSeenAt: prevStartup.lastFunding.firstSeenAt || nowIso,
                  lastSeenAt: nowIso,
                  verifiedAt: nowIso,
                  runId,
                  status: prevStartup.lastFunding.status || 'active',
                },
              }
            : {}),
          ...(prevStartup?.teamSizeBand
            ? {
                teamSizeBand: {
                  ...prevStartup.teamSizeBand,
                  firstSeenAt: prevStartup.teamSizeBand.firstSeenAt || nowIso,
                  lastSeenAt: nowIso,
                  verifiedAt: nowIso,
                  runId,
                  status: prevStartup.teamSizeBand.status || 'active',
                },
              }
            : {}),
          stackSignals: stackRes.facts,
          hiringSignal,
          entryLevelFriendly: prevStartup?.entryLevelFriendly || { flag: false },
          founderIds: refreshedFounderIds.length > 0 ? refreshedFounderIds : prevStartup.founderIds.map((id) => (id.includes(':') ? id : stableFounderId(sId, id))),
          discoveredFrom: prevStartup?.discoveredFrom || ycUrl,
          firstSeenAt: prevStartup?.firstSeenAt || nowIso,
          lastSeenAt: nowIso,
          verifiedAt: nowIso,
          runId,
          active: true,
        });

        nextStartupsMap.set(sId, startupObj);
        if (!prevStartup) added++;
        else updated++;
      } catch (err) {
        failed++;
        ctx.errors.push(`enrich(${domain}): ${err.message}`);
        if (prevStartup) {
          nextStartupsMap.set(prevStartup.id, prevStartup);
          for (const f of prevFounders) nextFoundersMap.set(f.id, f);
        }
      }
    }

    const nextStartups = [...nextStartupsMap.values()];
    const nextFounders = [...nextFoundersMap.values()];

    if (added > 0 || updated > 0 || stale > 0) {
      await writeJsonIfChanged(startupsPath, nextStartups, { dryRun: flags.dryRun });
      await writeJsonIfChanged(foundersPath, nextFounders, { dryRun: flags.dryRun });
    }

    return { added, updated, unchanged, stale, failed };
  },
};
