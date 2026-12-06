import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import {
  generateEmailPatterns,
  maskEmail,
  detectMxProvider,
  classifyEmailResult,
} from '../../../lib/services/email-intel.js';
import {
  normalizeRegistrableDomain,
  normalizeText,
  stableFounderId,
  stableStartupId,
  isWithinTtl,
} from '../../../lib/services/pipeline-core.js';
import { EmailBenchmarkEntrySchema } from '../../../lib/schemas.js';
import { readJsonSafe, writeJsonIfChanged, sleep } from '../utils.mjs';

function testPort25(host = 'gmail-smtp-in.l.google.com', timeoutMs = 3000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: 25 });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);
    socket.on('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });
    socket.on('error', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(false);
    });
  });
}

function smtpRcptProbe(mxHost, candidateEmails, domain, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: mxHost, port: 25 });
    let buffer = '';
    let step = 'greeting';
    let isCatchAll = null;
    let acceptedEmail = null;

    const finish = (status, ca = isCatchAll, acc = acceptedEmail) => {
      clearTimeout(timer);
      try {
        socket.write('QUIT\r\n');
      } catch {}
      socket.destroy();
      resolve({ smtpStatus: status, isCatchAll: ca, acceptedEmail: acc });
    };

    const timer = setTimeout(() => finish('error'), timeoutMs);
    socket.on('error', () => finish('error'));

    let idx = 0;
    const randomProbe = `footnote-nonexistent-${Date.now()}@${domain}`;

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!buffer.endsWith('\n')) return;
      const lines = buffer.trim().split('\r\n');
      const lastLine = lines[lines.length - 1] || '';
      buffer = '';

      const code = Number(lastLine.slice(0, 3));
      if (code >= 400 && code < 500) return finish('greylisted_aborted');

      if (step === 'greeting' && code === 220) {
        step = 'ehlo';
        socket.write('EHLO footnote-research.local\r\n');
      } else if (step === 'ehlo' && code === 250) {
        step = 'mail_from';
        socket.write('MAIL FROM:<verify@footnote-research.local>\r\n');
      } else if (step === 'mail_from' && code === 250) {
        step = 'catch_all';
        socket.write(`RCPT TO:<${randomProbe}>\r\n`);
      } else if (step === 'catch_all') {
        if (code === 250 || code === 251) {
          isCatchAll = true;
          return finish('skipped_catch_all', true, null);
        }
        isCatchAll = false;
        step = 'rcpt_candidate';
        if (candidateEmails.length === 0) return finish('rejected', false, null);
        socket.write(`RCPT TO:<${candidateEmails[idx]}>\r\n`);
      } else if (step === 'rcpt_candidate') {
        if (code === 250 || code === 251) {
          acceptedEmail = candidateEmails[idx];
          return finish('accepted', false, acceptedEmail);
        }
        idx++;
        if (idx >= candidateEmails.length || idx >= 3) {
          return finish('rejected', false, null);
        }
        socket.write(`RCPT TO:<${candidateEmails[idx]}>\r\n`);
      } else {
        finish('error');
      }
    });
  });
}

async function inspectDomainDns(domain) {
  let mxRecords = [];
  let hasSpf = false;
  let hasDmarc = false;

  try {
    mxRecords = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority);
  } catch {}

  try {
    const txt = await dns.resolveTxt(domain);
    hasSpf = txt.some((chunks) => chunks.join('').toLowerCase().includes('v=spf1'));
  } catch {}

  try {
    const dmarcTxt = await dns.resolveTxt(`_dmarc.${domain}`);
    hasDmarc = dmarcTxt.some((chunks) => chunks.join('').toLowerCase().includes('v=dmarc1'));
  } catch {}

  return {
    domain,
    mxRecords,
    hasMx: mxRecords.length > 0,
    mxProvider: detectMxProvider(mxRecords),
    hasSpf,
    hasDmarc,
    inspectedAt: new Date().toISOString(),
  };
}

export const emailIntelStage = {
  name: 'email-intel',
  ttlDays: 30,

  async run(ctx) {
    const { dataDir, rawDir, privateDir, flags, nowIso, logger } = ctx;
    const now = new Date(nowIso);

    const startups = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
    const founders = (await readJsonSafe(path.join(dataDir, 'founders.json'), [])) || [];
    const publicEmails = (await readJsonSafe(path.join(dataDir, 'public-emails.json'), [])) || [];
    const prevBenchmark = (await readJsonSafe(path.join(dataDir, 'email-benchmark.json'), null)) || {};
    const dnsCachePath = path.join(rawDir, 'dns-cache.json');
    const dnsCacheObj = (await readJsonSafe(dnsCachePath, {})) || {};
    const prevPrivateRaw = (await readJsonSafe(path.join(privateDir, 'email-intel-raw.json'), [])) || [];

    const startupById = new Map(startups.map((s) => [s.id, s]));

    // Support looking up previous entries by either stable founderId or (domain + masked/name) during migration
    const prevByFounderId = new Map();
    const prevByStartupAndDomain = new Map();
    for (const e of prevBenchmark.entries || []) {
      prevByFounderId.set(e.founderId, e);
      prevByStartupAndDomain.set(`${e.domain}|${e.maskedEmail}`, e);
    }

    const privateByFounderId = new Map();
    for (const r of prevPrivateRaw) {
      privateByFounderId.set(r.founderId, r);
    }

    // Group public pattern hints & personal counts per domain
    const publicPersonalByDomain = new Map();
    for (const pe of publicEmails) {
      if (pe.type === 'role' || pe.patternHint === 'generic') continue;
      const dom = normalizeRegistrableDomain(pe.domain);
      if (!dom) continue;
      if (!publicPersonalByDomain.has(dom)) publicPersonalByDomain.set(dom, []);
      publicPersonalByDomain.get(dom).push(pe);
    }

    let port25Reachable = Boolean(prevBenchmark.port25Reachable);
    const liveProbeActive = Boolean(flags.probe && !flags.offline);

    if (flags.probe && flags.offline) {
      logger?.('[email-intel] --offline overrides --probe; skipping live SMTP checks.');
    } else if (liveProbeActive) {
      logger?.(
        '[WARNING] --probe enabled: executing polite, rate-limited read-only SMTP RCPT checks (no DATA sent).'
      );
      port25Reachable = await testPort25();
      logger?.(`[email-intel] Outbound port 25 reachable: ${port25Reachable}`);
      if (!port25Reachable) {
        logger?.('[email-intel] Port 25 blocked on this network; skipping SMTP probes safely.');
      }
    }

    const nextEntries = [];
    const nextPrivateRaw = [];
    let dnsCacheDirty = false;
    let added = 0;
    let updated = 0;
    let unchanged = 0;
    const stale = 0;
    let failed = 0;

    // Track catch-all once per domain during live probe
    const domainProbeCache = new Map();

    for (const founder of founders) {
      const startup = startupById.get(founder.startupId);
      if (!startup) continue;
      const domain = normalizeRegistrableDomain(startup.domain || startup.website);
      if (!domain) continue;

      const sId = stableStartupId(domain);
      const fId = founder.id.includes(':') ? founder.id : stableFounderId(sId, founder.name);

      // Find previous entry (direct ID match or matching domain + legacy founder index/maskedEmail)
      let prevEntry = prevByFounderId.get(fId);
      if (!prevEntry) {
        const patterns = generateEmailPatterns(founder.name, domain);
        for (const p of patterns) {
          const masked = maskEmail(p.email);
          const candidatePrev = prevByStartupAndDomain.get(`${domain}|${masked}`);
          if (candidatePrev) {
            prevEntry = candidatePrev;
            break;
          }
        }
        if (!prevEntry) {
          // Fallback match by legacy founder slug pattern: slug + '-' + normalizeText(founder.name)
          const nameSlug = normalizeText(founder.name).replace(/[^a-z0-9]+/g, '-');
          prevEntry = (prevBenchmark.entries || []).find(
            (e) => e.domain === domain && e.founderId.endsWith(nameSlug)
          );
        }
      }

      if (flags.only && domain !== flags.only) {
        if (prevEntry) {
          nextEntries.push(prevEntry);
          const priv = privateByFounderId.get(prevEntry.founderId);
          if (priv) nextPrivateRaw.push(priv);
        }
        continue;
      }

      const isAlreadyNewSchema =
        prevEntry &&
        prevEntry.founderId === fId &&
        prevEntry.startupId === sId &&
        Boolean(prevEntry.tier) &&
        isWithinTtl(prevEntry.checkedAt, this.ttlDays, now, flags.force);

      if (isAlreadyNewSchema && !liveProbeActive) {
        nextEntries.push(prevEntry);
        const priv = privateByFounderId.get(fId) || privateByFounderId.get(prevEntry.founderId);
        if (priv) nextPrivateRaw.push({ ...priv, founderId: fId });
        unchanged++;
        continue;
      }

      try {
        // 1. Resolve or load cached DNS
        let dnsInfo = dnsCacheObj[domain];
        if (!dnsInfo && prevEntry) {
          dnsInfo = {
            domain,
            mxRecords: [],
            hasMx: Boolean(prevEntry.hasMx),
            mxProvider: prevEntry.mxProvider || 'Custom/Other',
            hasSpf: Boolean(prevEntry.hasSpf),
            hasDmarc: Boolean(prevEntry.hasDmarc),
            inspectedAt: prevEntry.checkedAt || nowIso,
          };
          dnsCacheObj[domain] = dnsInfo;
          dnsCacheDirty = true;
        }
        if (
          !flags.offline &&
          (!dnsInfo || !isWithinTtl(dnsInfo.inspectedAt, this.ttlDays, now, flags.force))
        ) {
          dnsInfo = await inspectDomainDns(domain);
          dnsCacheObj[domain] = dnsInfo;
          dnsCacheDirty = true;
        }
        if (!dnsInfo) {
          dnsInfo = {
            domain,
            mxRecords: [],
            hasMx: false,
            mxProvider: 'None',
            hasSpf: false,
            hasDmarc: false,
          };
        }

        const publicList = publicPersonalByDomain.get(domain) || [];
        const publicPatternHint = publicList[0]?.patternHint || null;
        const publicPersonalCount = publicList.length;

        const patterns = generateEmailPatterns(founder.name, domain);
        let chosen =
          patterns.find((p) => p.pattern === publicPatternHint) ||
          patterns.find((p) => p.pattern === prevEntry?.bestPattern) ||
          patterns[0] || { pattern: 'first', email: `unknown@${domain}` };

        let smtpStatus = prevEntry?.smtpStatus || (liveProbeActive ? 'error' : 'skipped_not_probed');
        let isCatchAll = prevEntry?.isCatchAll ?? null;

        if (liveProbeActive && port25Reachable && dnsInfo.hasMx && dnsInfo.mxRecords?.[0]?.exchange) {
          const cachedDomainProbe = domainProbeCache.get(domain);
          if (cachedDomainProbe?.isCatchAll === true) {
            isCatchAll = true;
            smtpStatus = 'skipped_catch_all';
          } else {
            const probe = await smtpRcptProbe(
              dnsInfo.mxRecords[0].exchange,
              patterns.slice(0, 3).map((p) => p.email),
              domain,
              3500
            );
            smtpStatus = probe.smtpStatus;
            isCatchAll = probe.isCatchAll;
            domainProbeCache.set(domain, { isCatchAll });
            if (probe.acceptedEmail) {
              const matched = patterns.find((p) => p.email === probe.acceptedEmail);
              if (matched) chosen = matched;
            }
            await sleep(250);
          }
        }

        const confirmedPublic = publicList.some(
          (pe) =>
            pe.maskedEmail === maskEmail(chosen.email) &&
            pe.personName &&
            normalizeText(pe.personName) === normalizeText(founder.name)
        );

        const classification = classifyEmailResult({
          hasMx: dnsInfo.hasMx,
          mxProvider: dnsInfo.mxProvider,
          confirmedPublic,
          publicPatternHint,
          publicPersonalCount,
          isCatchAll,
          smtpStatus,
          publicSourceUrl: publicList[0]?.sourceUrl || null,
        });

        const maskedEmail = prevEntry?.maskedEmail && !liveProbeActive && prevEntry.bestPattern === chosen.pattern
          ? prevEntry.maskedEmail
          : maskEmail(chosen.email);

        const entry = EmailBenchmarkEntrySchema.parse({
          founderId: fId,
          startupId: sId,
          domain,
          maskedEmail,
          bestPattern: prevEntry?.bestPattern || chosen.pattern,
          tier: classification.tier,
          sure: classification.sure,
          outcome: classification.outcome,
          evidenceLevel: classification.evidenceLevel,
          evidence: classification.evidence,
          patternSource: classification.patternSource,
          probeUnreliable: classification.probeUnreliable,
          mxProvider: dnsInfo.mxProvider,
          hasMx: dnsInfo.hasMx,
          hasSpf: dnsInfo.hasSpf,
          hasDmarc: dnsInfo.hasDmarc,
          isCatchAll,
          smtpStatus,
          checkedAt: prevEntry?.checkedAt || nowIso,
          verifiedAt: nowIso,
          runId: ctx.runId,
          reason: classification.reason,
          ...(prevEntry?.thirdParty ? { thirdParty: prevEntry.thirdParty } : {}),
          ...(prevEntry?.fallbackChannel ? { fallbackChannel: prevEntry.fallbackChannel } : {}),
        });

        nextEntries.push(entry);
        const prevPriv = privateByFounderId.get(fId) || privateByFounderId.get(prevEntry?.founderId);
        nextPrivateRaw.push(
          prevPriv
            ? { ...prevPriv, founderId: fId, tier: entry.tier, outcome: entry.outcome }
            : {
                founderId: fId,
                domain,
                candidatePatterns: patterns.map((p) => p.email),
                chosenEmail: chosen.email,
                tier: entry.tier,
                outcome: entry.outcome,
              }
        );

        if (!prevEntry) added++;
        else updated++;
      } catch (err) {
        failed++;
        ctx.errors.push(`email-intel(${fId}): ${err.message}`);
        if (prevEntry) nextEntries.push(prevEntry);
      }
    }

    if (dnsCacheDirty) {
      await writeJsonIfChanged(dnsCachePath, dnsCacheObj, { dryRun: flags.dryRun });
    }

    if (added > 0 || updated > 0 || nextEntries.length !== (prevBenchmark.entries || []).length) {
      const tierMix = {};
      const outcomeMix = {};
      const evidenceMix = {};
      const providerMix = {};
      let sureCount = 0;

      for (const e of nextEntries) {
        tierMix[e.tier] = (tierMix[e.tier] || 0) + 1;
        outcomeMix[e.outcome] = (outcomeMix[e.outcome] || 0) + 1;
        evidenceMix[e.evidenceLevel] = (evidenceMix[e.evidenceLevel] || 0) + 1;
        if (e.sure) sureCount++;
      }

      const uniqueDomains = [...new Set(startups.map((s) => normalizeRegistrableDomain(s.domain)).filter(Boolean))];
      let domainsWithMx = 0;
      let domainsWithSpf = 0;
      let domainsWithDmarc = 0;
      for (const dom of uniqueDomains) {
        const d = dnsCacheObj[dom];
        if (!d) continue;
        if (d.hasMx) domainsWithMx++;
        if (d.hasSpf) domainsWithSpf++;
        if (d.hasDmarc) domainsWithDmarc++;
        providerMix[d.mxProvider] = (providerMix[d.mxProvider] || 0) + 1;
      }

      const nextBenchmark = {
        ...prevBenchmark,
        generatedAt: prevBenchmark.generatedAt || nowIso,
        runtimeMs: prevBenchmark.runtimeMs || 0,
        port25Reachable,
        totals: {
          startups: startups.length,
          uniqueDomains: uniqueDomains.length,
          founders: nextEntries.length,
          domainsWithMx,
          domainsWithSpf,
          domainsWithDmarc,
          sure: sureCount,
        },
        tierMix,
        outcomeMix,
        evidenceMix,
        providerMix,
        entries: nextEntries,
      };

      await writeJsonIfChanged(path.join(dataDir, 'email-benchmark.json'), nextBenchmark, {
        dryRun: flags.dryRun,
      });
      await writeJsonIfChanged(path.join(privateDir, 'email-intel-raw.json'), nextPrivateRaw, {
        dryRun: flags.dryRun,
      });
    }

    return { added, updated, unchanged, stale, failed };
  },
};
