import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { readJsonSafe } from '../utils.mjs';

export const FORBIDDEN_USER_TABLES = [
  'workspaces',
  'profiles',
  'lists',
  'list_items',
  'drafts',
  'pipeline',
  'followups',
  'activity',
  'send_log',
];

/**
 * Idempotent upsert of startups, founders, and email_evidence into Postgres.
 * NEVER touches user tables (profiles, drafts, pipeline, lists, send_log, etc.).
 * Marks founders missing from /data/founders.json as inactive instead of deleting them.
 */
export async function seedToPostgres({ dataDir, sqlClient, dryRun = false, only = null }) {
  const startups = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
  const founders = (await readJsonSafe(path.join(dataDir, 'founders.json'), [])) || [];
  const bench = (await readJsonSafe(path.join(dataDir, 'email-benchmark.json'), null)) || {};
  const entries = bench.entries || [];

  const filteredStartups = only ? startups.filter((s) => s.domain === only) : startups;
  const targetStartupIds = new Set(filteredStartups.map((s) => s.id));
  const filteredFounders = only ? founders.filter((f) => targetStartupIds.has(f.startupId)) : founders;
  const targetFounderIds = new Set(filteredFounders.map((f) => f.id));
  const filteredEntries = only ? entries.filter((e) => targetFounderIds.has(e.founderId)) : entries;

  if (dryRun) {
    return {
      added: 0,
      updated: filteredStartups.length + filteredFounders.length + filteredEntries.length,
      unchanged: 0,
      stale: 0,
      failed: 0,
    };
  }

  let upserted = 0;
  let inactivated = 0;

  for (const s of filteredStartups) {
    await sqlClient(
      `INSERT INTO startups (id, data) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [s.id, JSON.stringify({ ...s, active: s.active !== false })]
    );
    upserted++;
  }

  for (const f of filteredFounders) {
    await sqlClient(
      `INSERT INTO founders (id, startup_id, data) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (id) DO UPDATE SET startup_id = EXCLUDED.startup_id, data = EXCLUDED.data`,
      [f.id, f.startupId, JSON.stringify({ ...f, active: f.active !== false })]
    );
    upserted++;
  }

  for (const e of filteredEntries) {
    await sqlClient(
      `INSERT INTO email_evidence (founder_id, masked_email, outcome, evidence, checked_at)
       VALUES ($1, $2, $3, $4::jsonb, $5::timestamptz)
       ON CONFLICT (founder_id) DO UPDATE SET
         masked_email = EXCLUDED.masked_email,
         outcome = EXCLUDED.outcome,
         evidence = EXCLUDED.evidence,
         checked_at = EXCLUDED.checked_at`,
      [
        e.founderId,
        e.maskedEmail,
        e.outcome,
        JSON.stringify({
          founderId: e.founderId,
          startupId: e.startupId,
          domain: e.domain,
          maskedEmail: e.maskedEmail,
          outcome: e.outcome,
          checkedAt: e.checkedAt,
          verifiedAt: e.verifiedAt || e.checkedAt,
          tier: e.tier,
          sure: e.sure,
          evidenceLevel: e.evidenceLevel,
          evidence: e.evidence,
          bestPattern: e.bestPattern,
          patternSource: e.patternSource,
          probeUnreliable: e.probeUnreliable,
          mxProvider: e.mxProvider,
          hasMx: e.hasMx,
          hasSpf: e.hasSpf,
          hasDmarc: e.hasDmarc,
          isCatchAll: e.isCatchAll,
          smtpStatus: e.smtpStatus,
          reason: e.reason,
          fallbackChannel: e.fallbackChannel || null,
          thirdParty: e.thirdParty || null,
        }),
        e.checkedAt,
      ]
    );
    upserted++;
  }

  // On full runs, mark previously seeded founders no longer found in founders.json as inactive (never delete)
  if (!only) {
    const existingRows = await sqlClient(`SELECT id, data FROM founders`);
    const activeSet = new Set(founders.map((f) => f.id));
    for (const row of existingRows || []) {
      if (!activeSet.has(row.id) && row.data?.active !== false) {
        await sqlClient(
          `UPDATE founders SET data = jsonb_set(data, '{active}', 'false'::jsonb, true) WHERE id = $1`,
          [row.id]
        );
        inactivated++;
      }
    }
  }

  return {
    added: 0,
    updated: upserted,
    unchanged: 0,
    stale: inactivated,
    failed: 0,
  };
}

export const seedStage = {
  name: 'seed',
  ttlDays: 0,

  async run(ctx) {
    const { dataDir, flags, logger } = ctx;
    if (flags.offline) {
      logger?.('[seed] --offline set: skipping Postgres seed (local /data/*.json already updated).');
      return { added: 0, updated: 0, unchanged: 0, stale: 0, failed: 0, skipped: true };
    }

    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      logger?.('[seed] DATABASE_URL not set: skipping Neon seed cleanly.');
      return { added: 0, updated: 0, unchanged: 0, stale: 0, failed: 0, skipped: true };
    }

    try {
      const sql = neon(dbUrl);
      const sqlClient = (text, params = []) => sql.query(text, params);
      return await seedToPostgres({
        dataDir,
        sqlClient,
        dryRun: flags.dryRun,
        only: flags.only,
      });
    } catch (err) {
      logger?.(`[seed] Neon unreachable (${err.message}); continuing in keyless JSON mode.`);
      return { added: 0, updated: 0, unchanged: 0, stale: 0, failed: 0, skipped: true, warning: err.message };
    }
  },
};
