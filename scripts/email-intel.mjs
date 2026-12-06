import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  generateEmailPatterns,
  maskEmail,
  detectMxProvider,
  classifyEmailResult,
} from '../lib/services/email-intel.js';
import { EmailBenchmarkEntrySchema } from '../lib/schemas.js';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const PRIVATE_DIR = path.join(ROOT, 'private');

/**
 * Test whether outbound TCP port 25 is reachable in this environment.
 */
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

/**
 * Polite read-only SMTP RCPT probe (never sends DATA, aborts on 4xx).
 */
function smtpRcptProbe(mxHost, candidateEmails, domain, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: mxHost, port: 25 });
    let buffer = '';
    let step = 'greeting';
    let isCatchAll = null;
    let acceptedEmail = null;
    let smtpStatus = 'error';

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
      if (code >= 400 && code < 500) {
        return finish('greylisted_aborted');
      }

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
  };
}

async function loadPublicControlsFromCache(domains) {
  const controls = new Map();
  const pagesDir = path.join(ROOT, 'data', 'raw', 'pages');
  for (const domain of domains) {
    const safeKey = `home_${domain}`.replace(/[^a-z0-9_.-]/gi, '_');
    try {
      const rec = JSON.parse(await fs.readFile(path.join(pagesDir, `${safeKey}.json`), 'utf8'));
      const matches = (rec.text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      const valid = matches
        .map((m) => m.toLowerCase())
        .filter((m) => m.endsWith(`@${domain}`) && !/\.(png|jpg|jpeg|svg|webp|gif)$/i.test(m));
      if (valid.length > 0) {
        controls.set(domain, [...new Set(valid)].slice(0, 2));
      }
    } catch {}
  }
  return controls;
}

async function main() {
  const startedAt = Date.now();
  await fs.mkdir(PRIVATE_DIR, { recursive: true });

  const startups = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'startups.json'), 'utf8'));
  const founders = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'founders.json'), 'utf8'));
  const publicEmails = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'public-emails.json'), 'utf8'));

  const startupMap = new Map(startups.map((s) => [s.id, s]));
  const publicPatternByDomain = new Map();
  for (const pe of publicEmails) {
    if (pe.patternHint !== 'generic' && !publicPatternByDomain.has(pe.domain)) {
      publicPatternByDomain.set(pe.domain, pe.patternHint);
    }
  }

  console.log('Testing outbound port 25 reachability...');
  const port25Reachable = await testPort25();
  console.log(`Outbound port 25 reachable: ${port25Reachable}`);

  const uniqueDomains = [...new Set(startups.map((s) => s.domain))];
  const publicControlsByDomain = await loadPublicControlsFromCache(uniqueDomains);
  console.log(`Inspecting DNS (MX, SPF, DMARC) for ${uniqueDomains.length} unique domains...`);

  const dnsCache = new Map();
  const batchSize = 10;
  for (let i = 0; i < uniqueDomains.length; i += batchSize) {
    const slice = uniqueDomains.slice(i, i + batchSize);
    const results = await Promise.all(slice.map((d) => inspectDomainDns(d)));
    for (const r of results) dnsCache.set(r.domain, r);
  }

  const entries = [];
  const rawPrivateEntries = [];
  const domainCatchAllByProvider = {};
  const calibration = {
    positiveControls: { total: 0, accepted: 0, rejected: 0, other: 0, byProvider: {} },
    negativeControls: { total: 0, rejectedNonCatchAll: 0, acceptedCatchAll: 0, other: 0, byProvider: {} },
  };

  // Group founders by domain so we keep strictly 1 SMTP connection per domain at a time,
  // while processing up to 8 different domains in parallel.
  const foundersByDomain = new Map();
  for (const f of founders) {
    const startup = startupMap.get(f.startupId);
    if (!startup) continue;
    if (!foundersByDomain.has(startup.domain)) foundersByDomain.set(startup.domain, []);
    foundersByDomain.get(startup.domain).push({ founder: f, startup });
  }

  const domainEntries = [...foundersByDomain.entries()];
  const domainBatchSize = 8;

  for (let i = 0; i < domainEntries.length; i += domainBatchSize) {
    const slice = domainEntries.slice(i, i + domainBatchSize);
    await Promise.all(
      slice.map(async ([domain, items]) => {
        const dnsInfo = dnsCache.get(domain) || {
          hasMx: false,
          mxRecords: [],
          mxProvider: 'None',
          hasSpf: false,
          hasDmarc: false,
        };
        const prov = dnsInfo.mxProvider;
        if (!domainCatchAllByProvider[prov]) {
          domainCatchAllByProvider[prov] = { catchAll: 0, nonCatchAll: 0, greylistedOrError: 0 };
        }
        const publicHint = publicPatternByDomain.get(domain) || null;
        let domainCatchAllKnown = null;
        let domainRecordedStats = false;

        // Run positive control once per domain if a published address exists in cache
        const posControls = publicControlsByDomain.get(domain) || [];
        if (port25Reachable && dnsInfo.hasMx && dnsInfo.mxRecords[0]?.exchange && posControls.length > 0) {
          const ctrlProbe = await smtpRcptProbe(dnsInfo.mxRecords[0].exchange, [posControls[0]], domain, 3000);
          calibration.positiveControls.total++;
          if (!calibration.positiveControls.byProvider[prov]) {
            calibration.positiveControls.byProvider[prov] = { total: 0, accepted: 0, rejected: 0, other: 0 };
          }
          calibration.positiveControls.byProvider[prov].total++;
          if (ctrlProbe.smtpStatus === 'accepted' || ctrlProbe.smtpStatus === 'skipped_catch_all') {
            calibration.positiveControls.accepted++;
            calibration.positiveControls.byProvider[prov].accepted++;
          } else if (ctrlProbe.smtpStatus === 'rejected') {
            calibration.positiveControls.rejected++;
            calibration.positiveControls.byProvider[prov].rejected++;
          } else {
            calibration.positiveControls.other++;
            calibration.positiveControls.byProvider[prov].other++;
          }
        }

        for (const { founder: f, startup } of items) {
          const patterns = generateEmailPatterns(f.name, domain);
          let chosen = patterns.find((p) => p.pattern === publicHint) || patterns[0] || {
            pattern: 'first',
            email: `unknown@${domain}`,
          };

          const confirmedPublic = posControls.some((addr) => addr === chosen.email);
          let smtpStatus = port25Reachable ? 'error' : 'skipped_port_blocked';
          let isCatchAll = domainCatchAllKnown;

          if (domainCatchAllKnown === true) {
            smtpStatus = 'skipped_catch_all';
          } else if (port25Reachable && dnsInfo.hasMx && dnsInfo.mxRecords[0]?.exchange) {
            const probe = await smtpRcptProbe(
              dnsInfo.mxRecords[0].exchange,
              patterns.slice(0, 3).map((p) => p.email),
              domain,
              3000
            );
            smtpStatus = probe.smtpStatus;
            isCatchAll = probe.isCatchAll;
            if (!domainRecordedStats) {
              domainRecordedStats = true;
              calibration.negativeControls.total++;
              if (!calibration.negativeControls.byProvider[prov]) {
                calibration.negativeControls.byProvider[prov] = { total: 0, rejectedNonCatchAll: 0, acceptedCatchAll: 0, other: 0 };
              }
              calibration.negativeControls.byProvider[prov].total++;
              if (isCatchAll === true) {
                domainCatchAllKnown = true;
                domainCatchAllByProvider[prov].catchAll++;
                calibration.negativeControls.acceptedCatchAll++;
                calibration.negativeControls.byProvider[prov].acceptedCatchAll++;
              } else if (isCatchAll === false) {
                domainCatchAllByProvider[prov].nonCatchAll++;
                calibration.negativeControls.rejectedNonCatchAll++;
                calibration.negativeControls.byProvider[prov].rejectedNonCatchAll++;
              } else {
                domainCatchAllByProvider[prov].greylistedOrError++;
                calibration.negativeControls.other++;
                calibration.negativeControls.byProvider[prov].other++;
              }
            }
            if (probe.acceptedEmail) {
              const matched = patterns.find((p) => p.email === probe.acceptedEmail);
              if (matched) chosen = matched;
            }
          }

          const classification = classifyEmailResult({
            hasMx: dnsInfo.hasMx,
            mxProvider: dnsInfo.mxProvider,
            confirmedPublic,
            publicPatternHint: publicHint,
            isCatchAll,
            smtpStatus,
            apiVerified: false,
          });

          const checkedAt = new Date().toISOString();
          const maskedEmail = maskEmail(chosen.email);

          const entry = EmailBenchmarkEntrySchema.parse({
            founderId: f.id,
            startupId: startup.id,
            domain,
            maskedEmail,
            bestPattern: chosen.pattern,
            outcome: classification.outcome,
            evidenceLevel: classification.evidenceLevel,
            mxProvider: dnsInfo.mxProvider,
            hasMx: dnsInfo.hasMx,
            hasSpf: dnsInfo.hasSpf,
            hasDmarc: dnsInfo.hasDmarc,
            isCatchAll,
            smtpStatus,
            checkedAt,
            reason: classification.reason,
          });

          entries.push(entry);
          rawPrivateEntries.push({
            founderId: f.id,
            domain,
            candidatePatterns: patterns.map((p) => p.email),
            chosenEmail: chosen.email,
            outcome: classification.outcome,
            evidenceLevel: classification.evidenceLevel,
          });
        }
      })
    );
  }

  const outcomeMix = {};
  const evidenceMix = {};
  const providerMix = {};
  let spfCount = 0;
  let dmarcCount = 0;
  let mxCount = 0;

  for (const d of dnsCache.values()) {
    if (d.hasMx) mxCount++;
    if (d.hasSpf) spfCount++;
    if (d.hasDmarc) dmarcCount++;
    providerMix[d.mxProvider] = (providerMix[d.mxProvider] || 0) + 1;
  }

  for (const e of entries) {
    outcomeMix[e.outcome] = (outcomeMix[e.outcome] || 0) + 1;
    evidenceMix[e.evidenceLevel] = (evidenceMix[e.evidenceLevel] || 0) + 1;
  }

  const runtimeMs = Date.now() - startedAt;

  const benchmark = {
    generatedAt: new Date().toISOString(),
    runtimeMs,
    port25Reachable,
    totals: {
      startups: startups.length,
      uniqueDomains: uniqueDomains.length,
      founders: entries.length,
      domainsWithMx: mxCount,
      domainsWithSpf: spfCount,
      domainsWithDmarc: dmarcCount,
    },
    outcomeMix,
    evidenceMix,
    providerMix,
    domainCatchAllByProvider,
    calibration,
    entries,
  };

  await fs.writeFile(path.join(DATA_DIR, 'email-benchmark.json'), JSON.stringify(benchmark, null, 2));
  await fs.writeFile(path.join(PRIVATE_DIR, 'email-intel-raw.json'), JSON.stringify(rawPrivateEntries, null, 2));

  console.log('\nEmail Intelligence Benchmark Complete:');
  console.log(`- Founders checked: ${entries.length} across ${uniqueDomains.length} domains in ${runtimeMs}ms`);
  console.log(`- Port 25 reachable: ${port25Reachable}`);
  console.log(`- Outcome mix:`, outcomeMix);
  console.log(`- Evidence mix:`, evidenceMix);
  console.log(`- Domain catch-all by provider:`, domainCatchAllByProvider);
  console.log(`- Calibration:`, JSON.stringify(calibration));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
