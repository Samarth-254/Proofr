import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  normalizeText,
  normalizeRegistrableDomain,
  stableStartupId,
  stableFounderId,
  upsertFactList,
} from '../lib/services/pipeline-core.js';
import { extractHarvestFromPage } from '../scripts/pipeline/stages/03-harvest.mjs';
import { evaluateLeaveOneOut, inferPersonalPattern } from '../lib/services/pattern-eval.js';
import { routeContactChannel } from '../lib/services/router.js';
import { findWithHunter } from '../lib/services/finders/hunter.js';
import { findWithProspeo } from '../lib/services/finders/prospeo.js';
import { seedToPostgres, FORBIDDEN_USER_TABLES } from '../scripts/pipeline/stages/07-seed.mjs';
import { runPipeline } from '../scripts/pipeline/run.mjs';

const mkAddr = (local, dom) => [local, dom].join('@');

test('stable-ID normalization handles subdomains, co.in, accents, and spaces', () => {
  assert.equal(normalizeText('  José   Álvarez '), 'jose alvarez');
  assert.equal(normalizeRegistrableDomain('https://WWW.App.Adalat.AI/team'), 'adalat.ai');
  assert.equal(normalizeRegistrableDomain('https://pay.razorpay.co.in/pricing'), 'razorpay.co.in');
  assert.equal(stableStartupId('https://bolna.ai/'), 'bolna.ai');
  assert.equal(stableFounderId('https://www.bolna.ai', '  Prateek   Sachan '), 'bolna.ai:prateek-sachan');
});

test('fact-level upsert handles add, unchanged, update, conflict, and stale without deleting', () => {
  const t1 = '2026-12-01T00:00:00.000Z';
  const t2 = '2026-12-02T00:00:00.000Z';

  // 1. Add
  const res1 = upsertFactList(
    [],
    [{ text: 'Voice AI platform', sourceUrl: 'https://acme.ai', confidence: 'high' }],
    { entityId: 'acme.ai', factType: 'whatTheyBuild', runId: 'r1', nowIso: t1 }
  );
  assert.equal(res1.stats.added, 1);
  assert.equal(res1.facts.length, 1);
  assert.equal(res1.facts[0].firstSeenAt, t1);
  assert.equal(res1.facts[0].status, 'active');

  // 2. Identical re-run -> unchanged, preserves timestamps
  const res2 = upsertFactList(
    res1.facts,
    [{ text: 'Voice AI platform', sourceUrl: 'https://acme.ai', confidence: 'high' }],
    { entityId: 'acme.ai', factType: 'whatTheyBuild', runId: 'r2', nowIso: t2 }
  );
  assert.equal(res2.stats.unchanged, 1);
  assert.equal(res2.stats.updated, 0);
  assert.equal(res2.facts[0].lastSeenAt, t1);

  // 3. Conflicting value from same sourceUrl -> keeps BOTH and marks status=conflict
  const res3 = upsertFactList(
    res2.facts,
    [{ text: 'Autonomous Enterprise Voice Agents', sourceUrl: 'https://acme.ai', confidence: 'high' }],
    { entityId: 'acme.ai', factType: 'whatTheyBuild', runId: 'r3', nowIso: t2 }
  );
  assert.equal(res3.stats.conflicts, 1);
  assert.equal(res3.facts.length, 2);
  assert.ok(res3.facts.every((f) => f.status === 'conflict'));

  // 4. Stale marking when source disappears on multi-valued fact list (never deletes)
  const edu1 = upsertFactList(
    [],
    [{ text: 'IIT Delhi', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
    { entityId: 'acme.ai:founder', factType: 'education', runId: 'r1', nowIso: t1 }
  );
  const edu2 = upsertFactList(edu1.facts, [], {
    entityId: 'acme.ai:founder',
    factType: 'education',
    runId: 'r2',
    nowIso: t2,
    markMissingStale: true,
  });
  assert.equal(edu2.stats.stale, 1);
  assert.equal(edu2.facts.length, 1);
  assert.equal(edu2.facts[0].status, 'stale');
});

test('harvest extraction separates personal vs role emails and captures grievance officer info', () => {
  const html = `
    <html>
      <body>
        <p>Contact us at <a href="mailto:${mkAddr('careers', 'acmecorp.in')}">${mkAddr('careers', 'acmecorp.in')}</a></p>
        <p>Support: ${mkAddr('hello', 'acmecorp.in')} | Off-domain: ${mkAddr('noise', 'othervendor.com')}</p>
        <p>Grievance Officer: Rohan Deshmukh — email <a href="mailto:${mkAddr('rohan.deshmukh', 'acmecorp.in')}">${mkAddr('rohan.deshmukh', 'acmecorp.in')}</a></p>
      </body>
    </html>
  `;
  const hits = extractHarvestFromPage({
    htmlOrText: html,
    domain: 'acmecorp.in',
    pageUrl: 'https://acmecorp.in/grievance',
    pageType: 'grievance',
  });

  const roles = hits.filter((h) => h.publicEntry.type === 'role');
  const personal = hits.filter((h) => h.publicEntry.type === 'personal');
  assert.equal(roles.length, 2);
  assert.equal(personal.length, 1);
  assert.equal(personal[0].publicEntry.maskedEmail, 'r***@acmecorp.in');
  assert.equal(personal[0].publicEntry.patternHint, 'first.last');
  assert.equal(personal[0].publicEntry.pageType, 'grievance');
  assert.equal(personal[0].publicEntry.personName, 'Rohan Deshmukh');
  assert.match(personal[0].publicEntry.personRole, /Grievance Officer/i);
  assert.ok(hits.every((h) => h.publicEntry.domain === 'acmecorp.in'));
});

test('leave-one-out pattern evaluator computes hit rate with n and prior', () => {
  assert.equal(inferPersonalPattern('r.verma', 'Rohan Verma'), 'f.last');
  assert.equal(inferPersonalPattern('rverma', 'Rohan Verma'), 'flast');

  const evalRes = evaluateLeaveOneOut([
    { domain: 'alpha.in', patternHint: 'first.last', type: 'personal' },
    { domain: 'alpha.in', patternHint: 'first.last', type: 'personal' },
    { domain: 'beta.in', patternHint: 'first', type: 'personal' },
    { domain: 'beta.in', patternHint: 'first', type: 'personal' },
    { domain: 'single.in', patternHint: 'flast', type: 'personal' },
  ]);
  assert.equal(evalRes.domainsTested, 2);
  assert.equal(evalRes.n, 4);
  assert.equal(evalRes.hits, 4);
  assert.equal(evalRes.hitRate, 1);
  assert.equal(evalRes.prior.totalPublishedPersonal, 5);
});

test('router gates direct email to T1-T3 and routes T4-T5 to fallback channel', () => {
  const startup = { domain: 'acme.in', website: 'https://acme.in', hiringSignal: { careersUrl: 'https://acme.in/jobs' } };
  const founder = { name: 'Asha Rao', contactChannels: { officialContactUrl: 'https://acme.in' } };
  const roleChannels = [
    { domain: 'acme.in', maskedEmail: 'careers (role)', type: 'role', sourceUrl: 'https://acme.in/careers' },
  ];

  const t1 = routeContactChannel({ founder, startup, emailEvidence: { tier: 'T1_published_official', maskedEmail: 'a***@acme.in' }, roleChannels });
  assert.equal(t1.sure, true);
  assert.equal(t1.directEmailAllowed, true);
  assert.equal(t1.mode, 'direct_email');

  const t3 = routeContactChannel({ founder, startup, emailEvidence: { tier: 'T3_pattern_from_2plus', maskedEmail: 'a***@acme.in' }, roleChannels });
  assert.equal(t3.sure, false);
  assert.equal(t3.directEmailAllowed, true);
  assert.equal(t3.mode, 'direct_email');

  const t4 = routeContactChannel({ founder, startup, emailEvidence: { tier: 'T4_pattern_from_1', maskedEmail: 'a***@acme.in' }, roleChannels });
  assert.equal(t4.directEmailAllowed, false);
  assert.equal(t4.mode, 'fallback_channel');
  assert.equal(t4.fallbackChannel.kind, 'role_email');
  assert.equal(t4.fallbackChannel.sourceUrl, 'https://acme.in/careers');
});

test('finder adapters cache by (provider, name, domain) and do not pay twice', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fn-finder-'));
  try {
    let fetchCount = 0;
    const mockFetch = async () => {
      fetchCount++;
      return {
        ok: true,
        json: async () => ({
          data: {
            email: mkAddr('asha.rao', 'acme.in'),
            score: 91,
            sources: [{ uri: 'https://acme.in/team' }],
          },
        }),
      };
    };

    const first = await findWithHunter({
      name: 'Asha Rao',
      domain: 'acme.in',
      cacheDir: tmpDir,
      apiKey: 'fake-hunter-key',
      fetchImpl: mockFetch,
    });
    assert.equal(first.status, 'found');
    assert.equal(first.maskedAddress, 'a***@acme.in');
    assert.equal(first.creditsUsed, 1);
    assert.equal(first.cached, false);
    assert.equal(fetchCount, 1);

    const second = await findWithHunter({
      name: 'Asha Rao',
      domain: 'acme.in',
      cacheDir: tmpDir,
      apiKey: 'fake-hunter-key',
      fetchImpl: mockFetch,
    });
    assert.equal(second.cached, true);
    assert.equal(second.creditsUsed, 0);
    assert.equal(fetchCount, 1);

    const prospeoSkipped = await findWithProspeo({
      name: 'Asha Rao',
      domain: 'acme.in',
      cacheDir: tmpDir,
      apiKey: '',
    });
    assert.equal(prospeoSkipped.status, 'skipped_no_key');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('seedToPostgres uses ON CONFLICT DO UPDATE, marks missing founders inactive, and never touches user tables', async () => {
  const tmpData = await fs.mkdtemp(path.join(os.tmpdir(), 'fn-seed-'));
  try {
    await fs.writeFile(
      path.join(tmpData, 'startups.json'),
      JSON.stringify([{ id: 'acme.in', name: 'Acme', domain: 'acme.in' }])
    );
    await fs.writeFile(
      path.join(tmpData, 'founders.json'),
      JSON.stringify([{ id: 'acme.in:asha-rao', startupId: 'acme.in', name: 'Asha Rao' }])
    );
    await fs.writeFile(
      path.join(tmpData, 'email-benchmark.json'),
      JSON.stringify({
        entries: [
          {
            founderId: 'acme.in:asha-rao',
            maskedEmail: 'a***@acme.in',
            outcome: 'handshake_accepted',
            tier: 'T2_handshake_accepted',
            checkedAt: '2026-12-06T00:00:00.000Z',
          },
        ],
      })
    );

    const queries = [];
    const mockSql = async (text, params) => {
      queries.push({ text, params });
      if (text.trim().startsWith('SELECT id, data FROM founders')) {
        return [
          { id: 'acme.in:asha-rao', data: { active: true } },
          { id: 'oldco.in:removed-founder', data: { active: true } },
        ];
      }
      return [];
    };

    const res = await seedToPostgres({ dataDir: tmpData, sqlClient: mockSql });
    assert.equal(res.updated, 3);
    assert.equal(res.stale, 1);

    const allSql = queries.map((q) => q.text).join('\n');
    assert.match(allSql, /INSERT INTO startups.*ON CONFLICT \(id\) DO UPDATE/is);
    assert.match(allSql, /INSERT INTO founders.*ON CONFLICT \(id\) DO UPDATE/is);
    assert.match(allSql, /INSERT INTO email_evidence.*ON CONFLICT \(founder_id\) DO UPDATE/is);
    assert.match(allSql, /UPDATE founders SET data = jsonb_set/i);
    assert.equal(/\bDELETE\s+FROM\b/i.test(allSql), false);

    for (const tbl of FORBIDDEN_USER_TABLES) {
      assert.equal(new RegExp(`\\b${tbl}\\b`, 'i').test(allSql), false, `Must never touch user table ${tbl}`);
    }
  } finally {
    await fs.rm(tmpData, { recursive: true, force: true });
  }
});

test('running offline pipeline twice in a row produces ZERO changes on the second run', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fn-idemp-'));
  try {
    const tmpData = path.join(tmpRoot, 'data');
    const tmpRaw = path.join(tmpData, 'raw');
    const tmpPriv = path.join(tmpRoot, 'private');
    await fs.mkdir(path.join(tmpRaw, 'pages'), { recursive: true });
    await fs.mkdir(tmpPriv, { recursive: true });

    // Copy curated data files from repo into isolated temp root
    const repoData = path.join(process.cwd(), 'data');
    for (const file of ['startups.json', 'founders.json', 'public-emails.json', 'email-benchmark.json']) {
      await fs.copyFile(path.join(repoData, file), path.join(tmpData, file));
    }
    for (const file of ['candidates.json', 'yc-india.json', 'dns-cache.json']) {
      await fs.copyFile(path.join(repoData, 'raw', file), path.join(tmpRaw, file));
    }

    const r1 = await runPipeline({
      root: tmpRoot,
      dataDir: tmpData,
      rawDir: tmpRaw,
      privateDir: tmpPriv,
      offline: true,
      logger: () => {},
    });
    assert.equal(r1.totals.failed, 0);

    const snap1 = await Promise.all([
      fs.readFile(path.join(tmpData, 'startups.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'founders.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'public-emails.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'email-benchmark.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'pattern-eval.json'), 'utf8'),
    ]);

    const r2 = await runPipeline({
      root: tmpRoot,
      dataDir: tmpData,
      rawDir: tmpRaw,
      privateDir: tmpPriv,
      offline: true,
      logger: () => {},
    });

    assert.equal(r2.totals.added, 0, 'second offline run must add 0 records');
    assert.equal(r2.totals.updated, 0, 'second offline run must update 0 records');
    assert.equal(r2.totals.stale, 0, 'second offline run must mark 0 stale records');
    assert.equal(r2.totals.failed, 0, 'second offline run must fail 0 records');

    const snap2 = await Promise.all([
      fs.readFile(path.join(tmpData, 'startups.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'founders.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'public-emails.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'email-benchmark.json'), 'utf8'),
      fs.readFile(path.join(tmpData, 'pattern-eval.json'), 'utf8'),
    ]);

    assert.deepEqual(snap2, snap1, 'data artifacts must be byte-for-byte identical on second offline run');
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
