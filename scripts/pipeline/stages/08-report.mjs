import fs from 'node:fs/promises';
import path from 'node:path';
import { readJsonSafe } from '../utils.mjs';

export const reportStage = {
  name: 'report',
  ttlDays: 0,

  async run(ctx) {
    const { dataDir, runId, startedAtMs, nowIso, flags, stageReports, creditsSpent, errors } = ctx;

    const startups = (await readJsonSafe(path.join(dataDir, 'startups.json'), [])) || [];
    const founders = (await readJsonSafe(path.join(dataDir, 'founders.json'), [])) || [];
    const bench = (await readJsonSafe(path.join(dataDir, 'email-benchmark.json'), {})) || {};
    const evalData = (await readJsonSafe(path.join(dataDir, 'pattern-eval.json'), null)) || null;

    const finishedAt = new Date().toISOString();
    const durationMs = Date.now() - startedAtMs;

    const totals = {
      added: 0,
      updated: 0,
      unchanged: 0,
      stale: 0,
      failed: 0,
    };
    for (const s of stageReports) {
      totals.added += s.added || 0;
      totals.updated += s.updated || 0;
      totals.unchanged += s.unchanged || 0;
      totals.stale += s.stale || 0;
      totals.failed += s.failed || 0;
    }

    const report = {
      runId,
      startedAt: nowIso,
      finishedAt,
      durationMs,
      flags,
      stages: stageReports,
      totals,
      creditsSpent,
      errors,
      datasetSummary: {
        startups: startups.length,
        founders: founders.length,
        tierMix: bench.tierMix || {},
        sure: bench.totals?.sure || 0,
        patternEval: evalData
          ? {
              domainsTested: evalData.domainsTested,
              n: evalData.n,
              hits: evalData.hits,
              hitRate: evalData.hitRate,
            }
          : null,
      },
    };

    ctx.report = report;

    if (!flags.dryRun) {
      const runsDir = path.join(dataDir, 'runs');
      await fs.mkdir(runsDir, { recursive: true });
      const safeTs = nowIso.replace(/[:.]/g, '-');
      const runFile = path.join(runsDir, `${safeTs}.json`);
      await fs.writeFile(runFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
      await fs.writeFile(path.join(dataDir, 'last-run.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }

    return {
      added: 0,
      updated: 0,
      unchanged: stageReports.length,
      stale: 0,
      failed: 0,
    };
  },
};
