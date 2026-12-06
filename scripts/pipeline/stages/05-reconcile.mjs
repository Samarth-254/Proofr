import fs from 'node:fs/promises';
import path from 'node:path';
import {
  classifyEmailResult,
  generateEmailPatterns,
  maskEmail,
} from '../../../lib/services/email-intel.js';
import { evaluateLeaveOneOut } from '../../../lib/services/pattern-eval.js';
import { routeContactChannel } from '../../../lib/services/router.js';
import {
  normalizeRegistrableDomain,
  normalizeText,
  stableFounderId,
  stableStartupId,
} from '../../../lib/services/pipeline-core.js';
import { EmailBenchmarkEntrySchema } from '../../../lib/schemas.js';
import { findWithHunter } from '../../../lib/services/finders/hunter.js';
import { findWithProspeo } from '../../../lib/services/finders/prospeo.js';
import { readJsonSafe, writeJsonIfChanged } from '../utils.mjs';

function sameSemanticsBenchmarkEntry(a, b) {
  if (!a || !b) return false;
  return (
    a.founderId === b.founderId &&
    a.startupId === b.startupId &&
    a.domain === b.domain &&
    a.maskedEmail === b.maskedEmail &&
    a.bestPattern === b.bestPattern &&
    a.tier === b.tier &&
    a.sure === b.sure &&
    a.outcome === b.outcome &&
    a.evidenceLevel === b.evidenceLevel &&
    a.patternSource === b.patternSource &&
    Boolean(a.probeUnreliable) === Boolean(b.probeUnreliable) &&
    JSON.stringify(a.evidence || []) === JSON.stringify(b.evidence || []) &&
    JSON.stringify(a.fallbackChannel || null) === JSON.stringify(b.fallbackChannel || null) &&
    JSON.stringify(a.thirdParty || null) === JSON.stringify(b.thirdParty || null)
  );
}

export const reconcileStage = {
  name: 'reconcile',
  ttlDays: 0,

  async run(ctx) {
    const { dataDir, privateDir, flags, nowIso, logger } = ctx;

    const startups = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
    const founders = (await readJsonSafe(path.join(dataDir, 'founders.json'), [])) || [];
    const publicEmails = (await readJsonSafe(path.join(dataDir, 'public-emails.json'), [])) || [];
    const benchmarkPath = path.join(dataDir, 'email-benchmark.json');
    const prevBenchmark = (await readJsonSafe(benchmarkPath, {})) || {};
    const patternEvalPath = path.join(dataDir, 'pattern-eval.json');
    const prevPatternEval = await readJsonSafe(patternEvalPath, null);
    const baselinePath = path.join(dataDir, 'baseline-thirdparty.json');
    const prevBaseline = await readJsonSafe(baselinePath, null);

    // 1. Evaluate leave-one-out accuracy + dataset prior
    const personalPublic = publicEmails.filter((p) => p.type !== 'role' && p.patternHint !== 'generic');
    const rolePublic = publicEmails.filter((p) => p.type === 'role' || p.patternHint === 'generic');

    const evalResult = evaluateLeaveOneOut(personalPublic);
    const prevEvalComparable = prevPatternEval
      ? {
          domainsTested: prevPatternEval.domainsTested,
          n: prevPatternEval.n,
          hits: prevPatternEval.hits,
          hitRate: prevPatternEval.hitRate,
          prior: prevPatternEval.prior,
          details: prevPatternEval.details,
        }
      : null;
    const nextEvalComparable = {
      domainsTested: evalResult.domainsTested,
      n: evalResult.n,
      hits: evalResult.hits,
      hitRate: evalResult.hitRate,
      prior: evalResult.prior,
      details: evalResult.details,
    };
    const evalChanged = JSON.stringify(prevEvalComparable) !== JSON.stringify(nextEvalComparable);
    const nextPatternEval = {
      ...evalResult,
      generatedAt: !evalChanged && prevPatternEval?.generatedAt ? prevPatternEval.generatedAt : nowIso,
    };
    if (evalChanged || !prevPatternEval) {
      await writeJsonIfChanged(patternEvalPath, nextPatternEval, { dryRun: flags.dryRun });
    }

    const startupById = new Map(startups.map((s) => [s.id, s]));
    const prevByFounderId = new Map((prevBenchmark.entries || []).map((e) => [e.founderId, e]));

    const publicByDomain = new Map();
    for (const pe of personalPublic) {
      const dom = normalizeRegistrableDomain(pe.domain);
      if (!dom) continue;
      if (!publicByDomain.has(dom)) publicByDomain.set(dom, []);
      publicByDomain.get(dom).push(pe);
    }

    // Determine non-catch-all positive control count honestly
    const domainIsCatchAllMap = new Map();
    for (const e of prevBenchmark.entries || []) {
      if (e.domain && typeof e.isCatchAll === 'boolean') {
        domainIsCatchAllMap.set(e.domain, e.isCatchAll);
      }
    }
    const nonCatchAllPublicDomains = new Set();
    for (const [dom, isCa] of domainIsCatchAllMap.entries()) {
      if (isCa === false && publicByDomain.has(dom)) {
        nonCatchAllPublicDomains.add(dom);
      }
    }

    // Optional third-party finder gate
    const hunterKey = process.env.HUNTER_API_KEY;
    const prospeoKey = process.env.PROSPEO_API_KEY;
    const findersEnabled = Boolean(flags.finders && !flags.offline);
    if (flags.finders && flags.offline) {
      logger?.('[reconcile] --offline set: skipping live third-party finder API calls.');
    } else if (flags.finders && !hunterKey && !prospeoKey) {
      logger?.('[reconcile] --finders requested, but HUNTER_API_KEY and PROSPEO_API_KEY are unset; skipping cleanly.');
    }

    let creditsRemaining = Math.max(0, Number(flags.maxCredits ?? 20));
    const finderCacheDir = path.join(privateDir, 'finder-cache');
    const finderRawPath = path.join(privateDir, 'finder-raw.json');
    const finderRawList = (await readJsonSafe(finderRawPath, [])) || [];
    const finderRawMap = new Map(finderRawList.map((r) => [`${r.provider}|${r.founderId}`, r]));

    const nextEntries = [];
    let added = 0;
    let updated = 0;
    let unchanged = 0;
    const stale = 0;
    let failed = 0;

    for (const founder of founders) {
      const startup = startupById.get(founder.startupId);
      if (!startup) continue;
      const domain = normalizeRegistrableDomain(startup.domain || startup.website);
      if (!domain) continue;

      const sId = startup.id || stableStartupId(domain);
      const fId = founder.id || stableFounderId(sId, founder.name);
      const prev = prevByFounderId.get(fId);

      if (flags.only && domain !== flags.only) {
        if (prev) nextEntries.push(prev);
        continue;
      }

      try {
        const domainPublic = publicByDomain.get(domain) || [];
        const publicHint = domainPublic[0]?.patternHint || null;
        const patterns = generateEmailPatterns(founder.name, domain);
        const priorFormat = evalResult.prior.bestPriorFormat || 'first';

        // Pick single primary pattern based on probe/public/prior
        let chosen =
          (prev?.smtpStatus === 'accepted' && patterns.find((p) => p.pattern === prev.bestPattern)) ||
          (publicHint && patterns.find((p) => p.pattern === publicHint)) ||
          patterns.find((p) => p.pattern === prev?.bestPattern) ||
          patterns.find((p) => p.pattern === priorFormat) ||
          patterns[0] || { pattern: 'first', email: `unknown@${domain}` };

        const confirmedPublic = domainPublic.some(
          (pe) =>
            pe.maskedEmail === maskEmail(chosen.email) &&
            pe.personName &&
            normalizeText(pe.personName) === normalizeText(founder.name)
        );

        const classification = classifyEmailResult({
          hasMx: prev ? Boolean(prev.hasMx) : false,
          mxProvider: prev?.mxProvider || 'None',
          confirmedPublic,
          publicPatternHint: publicHint,
          publicPersonalCount: domainPublic.length,
          isCatchAll: prev?.isCatchAll ?? null,
          smtpStatus: prev?.smtpStatus || 'skipped_not_probed',
          priorFormat,
          publicSourceUrl: domainPublic[0]?.sourceUrl || null,
        });

        let thirdParty = prev?.thirdParty;
        if (findersEnabled && !classification.sure && creditsRemaining > 0 && (hunterKey || prospeoKey)) {
          let fRes = null;
          if (hunterKey) {
            fRes = await findWithHunter({
              name: founder.name,
              domain,
              cacheDir: finderCacheDir,
              apiKey: hunterKey,
            });
          }
          if ((!fRes || fRes.status === 'skipped_no_key' || fRes.status === 'not_found') && prospeoKey && creditsRemaining - (fRes?.creditsUsed || 0) > 0) {
            const pRes = await findWithProspeo({
              name: founder.name,
              domain,
              cacheDir: finderCacheDir,
              apiKey: prospeoKey,
            });
            if (!fRes || pRes.status === 'found' || pRes.status === 'valid') fRes = pRes;
          }
          if (fRes && fRes.status !== 'skipped_no_key') {
            creditsRemaining = Math.max(0, creditsRemaining - (fRes.creditsUsed || 0));
            ctx.creditsSpent += fRes.creditsUsed || 0;
            thirdParty = {
              provider: fRes.provider,
              status: fRes.status,
              maskedAddress: fRes.maskedAddress || null,
              confidence: fRes.confidence ?? null,
              sources: fRes.sources || [],
              checkedAt: nowIso,
              credits: fRes.creditsUsed || 0,
            };
            if (fRes.rawAddress) {
              finderRawMap.set(`${fRes.provider}|${fId}`, {
                founderId: fId,
                domain,
                provider: fRes.provider,
                rawAddress: fRes.rawAddress,
                status: fRes.status,
                confidence: fRes.confidence,
                checkedAt: nowIso,
              });
            }
          }
        }

        const provisionalEntry = {
          founderId: fId,
          startupId: sId,
          domain,
          maskedEmail: prev?.maskedEmail || maskEmail(chosen.email),
          bestPattern: chosen.pattern,
          tier: classification.tier,
          sure: classification.sure,
          outcome: classification.outcome,
          evidenceLevel: classification.evidenceLevel,
          evidence: classification.evidence,
          patternSource: classification.patternSource,
          probeUnreliable: classification.probeUnreliable,
          mxProvider: prev?.mxProvider || 'None',
          hasMx: Boolean(prev?.hasMx),
          hasSpf: Boolean(prev?.hasSpf),
          hasDmarc: Boolean(prev?.hasDmarc),
          isCatchAll: prev?.isCatchAll ?? null,
          smtpStatus: prev?.smtpStatus || 'skipped_not_probed',
          checkedAt: prev?.checkedAt || nowIso,
          verifiedAt: prev?.verifiedAt || nowIso,
          runId: prev?.runId || ctx.runId,
          reason: classification.reason,
          ...(thirdParty ? { thirdParty } : {}),
        };

        const routed = routeContactChannel({
          founder,
          startup,
          emailEvidence: provisionalEntry,
          roleChannels: rolePublic,
        });

        const nextEntry = EmailBenchmarkEntrySchema.parse({
          ...provisionalEntry,
          ...(routed.fallbackChannel ? { fallbackChannel: routed.fallbackChannel } : {}),
        });

        nextEntries.push(nextEntry);

        if (!prev) {
          added++;
        } else if (!sameSemanticsBenchmarkEntry(prev, nextEntry)) {
          nextEntry.verifiedAt = nowIso;
          nextEntry.runId = ctx.runId;
          updated++;
        } else {
          // Preserve identical entry verbatim so disk stays 100% unchanged
          nextEntries[nextEntries.length - 1] = prev;
          unchanged++;
        }
      } catch (err) {
        failed++;
        ctx.errors.push(`reconcile(${fId}): ${err.message}`);
        if (prev) nextEntries.push(prev);
      }
    }

    // Compute baseline comparison report for third-party finders (aggregates + masked statuses only)
    const entriesWithTp = nextEntries.filter((e) => e.thirdParty);
    const sameDomainProviders = {};
    let agreedOnMasked = 0;
    let comparableCount = 0;
    for (const e of entriesWithTp) {
      const prov = e.thirdParty.provider;
      if (!sameDomainProviders[prov]) {
        sameDomainProviders[prov] = { total: 0, found: 0, agreedMasked: 0, credits: 0 };
      }
      sameDomainProviders[prov].total++;
      sameDomainProviders[prov].credits += e.thirdParty.credits || 0;
      if (e.thirdParty.maskedAddress) {
        sameDomainProviders[prov].found++;
        comparableCount++;
        if (e.thirdParty.maskedAddress === e.maskedEmail) {
          agreedOnMasked++;
          sameDomainProviders[prov].agreedMasked++;
        }
      }
    }

    const nextBaselineComparable = {
      nChecked: entriesWithTp.length,
      nComparable: comparableCount,
      agreedOnMasked,
      agreementRate: comparableCount > 0 ? Number((agreedOnMasked / comparableCount).toFixed(4)) : null,
      byProvider: sameDomainProviders,
      providerTermsNote:
        'Third-party results cached locally per provider terms; only aggregates and masked statuses are published, and independent tiers are never overwritten.',
    };
    const prevBaselineComparable = prevBaseline
      ? {
          nChecked: prevBaseline.nChecked,
          nComparable: prevBaseline.nComparable,
          agreedOnMasked: prevBaseline.agreedOnMasked,
          agreementRate: prevBaseline.agreementRate,
          byProvider: prevBaseline.byProvider,
          providerTermsNote: prevBaseline.providerTermsNote,
        }
      : null;

    if (
      !prevBaseline ||
      JSON.stringify(prevBaselineComparable) !== JSON.stringify(nextBaselineComparable)
    ) {
      await writeJsonIfChanged(
        baselinePath,
        {
          generatedAt: prevBaseline?.generatedAt && JSON.stringify(prevBaselineComparable) === JSON.stringify(nextBaselineComparable)
            ? prevBaseline.generatedAt
            : nowIso,
          ...nextBaselineComparable,
        },
        { dryRun: flags.dryRun }
      );
    }

    if (finderRawMap.size > 0 && !flags.dryRun) {
      await fs.mkdir(privateDir, { recursive: true });
      await writeJsonIfChanged(finderRawPath, [...finderRawMap.values()], { dryRun: flags.dryRun });
    }

    // Recompute summary metrics cleanly and write email-benchmark.json only when changed
    if (
      added > 0 ||
      updated > 0 ||
      nextEntries.length !== (prevBenchmark.entries || []).length ||
      !prevBenchmark.tierMix ||
      !prevBenchmark.calibration?.positiveControlsNonCatchAll
    ) {
      const tierMix = {};
      const outcomeMix = {};
      const evidenceMix = {};
      let sureCount = 0;

      for (const e of nextEntries) {
        tierMix[e.tier] = (tierMix[e.tier] || 0) + 1;
        outcomeMix[e.outcome] = (outcomeMix[e.outcome] || 0) + 1;
        evidenceMix[e.evidenceLevel] = (evidenceMix[e.evidenceLevel] || 0) + 1;
        if (e.sure) sureCount++;
      }

      // Fix misleading positive-control rate: explicitly annotate non-catch-all positive controls count
      const prevCal = prevBenchmark.calibration || {};
      const nextCalibration = {
        ...prevCal,
        positiveControlsNonCatchAll: {
          domainsTested: nonCatchAllPublicDomains.size,
          note: 'Positive-control accuracy is meaningful only on domains where the random control was rejected (non-catch-all).',
        },
      };

      const nextBenchmark = {
        ...prevBenchmark,
        generatedAt: prevBenchmark.generatedAt || nowIso,
        totals: {
          ...(prevBenchmark.totals || {}),
          startups: startups.length,
          founders: nextEntries.length,
          sure: sureCount,
        },
        tierMix,
        outcomeMix,
        evidenceMix,
        calibration: nextCalibration,
        entries: nextEntries,
      };

      await writeJsonIfChanged(benchmarkPath, nextBenchmark, { dryRun: flags.dryRun });
    }

    return { added, updated, unchanged, stale, failed };
  },
};
