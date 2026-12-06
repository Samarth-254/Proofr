import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeRegistrableDomain } from '../../lib/services/pipeline-core.js';
import { discoverStage } from './stages/01-discover.mjs';
import { enrichStage } from './stages/02-enrich.mjs';
import { harvestStage } from './stages/03-harvest.mjs';
import { emailIntelStage } from './stages/04-email-intel.mjs';
import { reconcileStage } from './stages/05-reconcile.mjs';
import { validateStage } from './stages/06-validate.mjs';
import { seedStage } from './stages/07-seed.mjs';
import { reportStage } from './stages/08-report.mjs';

export const PIPELINE_STAGES = [
  discoverStage,
  enrichStage,
  harvestStage,
  emailIntelStage,
  reconcileStage,
  validateStage,
  seedStage,
  reportStage,
];

export function parsePipelineArgs(argv = []) {
  const flags = {
    stage: null,
    only: null,
    dryRun: false,
    force: false,
    offline: false,
    probe: false,
    finders: false,
    maxCredits: 20,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--stage' && argv[i + 1]) {
      flags.stage = argv[++i];
    } else if (arg.startsWith('--stage=')) {
      flags.stage = arg.slice('--stage='.length);
    } else if (arg === '--only' && argv[i + 1]) {
      flags.only = normalizeRegistrableDomain(argv[++i]) || argv[i];
    } else if (arg.startsWith('--only=')) {
      const val = arg.slice('--only='.length);
      flags.only = normalizeRegistrableDomain(val) || val;
    } else if (arg === '--dry-run') {
      flags.dryRun = true;
    } else if (arg === '--force') {
      flags.force = true;
    } else if (arg === '--offline') {
      flags.offline = true;
    } else if (arg === '--probe') {
      flags.probe = true;
    } else if (arg === '--finders') {
      flags.finders = true;
    } else if (arg === '--max-credits' && argv[i + 1]) {
      flags.maxCredits = Number(argv[++i]) || 0;
    } else if (arg.startsWith('--max-credits=')) {
      flags.maxCredits = Number(arg.slice('--max-credits='.length)) || 0;
    }
  }

  return flags;
}

export async function runPipeline(options = {}) {
  const root = options.root || process.cwd();
  const dataDir = options.dataDir || path.join(root, 'data');
  const rawDir = options.rawDir || path.join(dataDir, 'raw');
  const privateDir = options.privateDir || path.join(root, 'private');

  const flags = {
    stage: options.stage || null,
    only: options.only ? normalizeRegistrableDomain(options.only) || options.only : null,
    dryRun: Boolean(options.dryRun),
    force: Boolean(options.force),
    offline: Boolean(options.offline),
    probe: Boolean(options.probe),
    finders: Boolean(options.finders),
    maxCredits: options.maxCredits ?? 20,
  };

  const selectedStages = flags.stage
    ? PIPELINE_STAGES.filter((s) => s.name === flags.stage)
    : PIPELINE_STAGES;

  if (flags.stage && selectedStages.length === 0) {
    throw new Error(
      `Unknown stage "${flags.stage}". Valid stages: ${PIPELINE_STAGES.map((s) => s.name).join(', ')}`
    );
  }

  const startedAtMs = Date.now();
  const nowIso = new Date(startedAtMs).toISOString();
  const runId = `run_${startedAtMs}_${crypto.randomBytes(3).toString('hex')}`;
  const logger = options.logger ?? ((msg) => console.log(msg));

  const ctx = {
    root,
    dataDir,
    rawDir,
    privateDir,
    runId,
    startedAtMs,
    nowIso,
    flags,
    stageReports: [],
    creditsSpent: 0,
    errors: [],
    logger,
    report: null,
  };

  if (flags.probe && !flags.offline) {
    logger('[WARNING] --probe active: polite rate-limited SMTP RCPT checks enabled (never use from web app).');
  }
  if (flags.finders && !flags.offline) {
    logger(`[NOTICE] --finders active (max-credits=${flags.maxCredits}): will only query non-sure founders.`);
  }

  for (const stage of selectedStages) {
    const t0 = Date.now();
    try {
      const res = await stage.run(ctx);
      const durationMs = Date.now() - t0;
      const entry = {
        name: stage.name,
        ttlDays: stage.ttlDays,
        added: res.added || 0,
        updated: res.updated || 0,
        unchanged: res.unchanged || 0,
        stale: res.stale || 0,
        failed: res.failed || 0,
        skipped: Boolean(res.skipped),
        durationMs,
      };
      if (stage.name !== 'report') {
        ctx.stageReports.push(entry);
      }
      logger(
        `[${stage.name}] +${entry.added} ~${entry.updated} =${entry.unchanged} stale:${entry.stale} err:${entry.failed} (${durationMs}ms)${entry.skipped ? ' [skipped]' : ''}`
      );
    } catch (err) {
      const durationMs = Date.now() - t0;
      ctx.errors.push(`${stage.name}: ${err.message}`);
      ctx.stageReports.push({
        name: stage.name,
        ttlDays: stage.ttlDays,
        added: 0,
        updated: 0,
        unchanged: 0,
        stale: 0,
        failed: 1,
        durationMs,
        error: err.message,
      });
      logger(`[${stage.name}] FAILED: ${err.message}`);
      throw err;
    }
  }

  // Always return a report structure even for single --stage invocations
  if (!ctx.report) {
    await reportStage.run(ctx);
  }

  return ctx.report;
}

const isCli =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCli) {
  const flags = parsePipelineArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(`Usage: npm run pipeline -- [options]

Stages: ${PIPELINE_STAGES.map((s) => s.name).join(' > ')}

Options:
  --stage <name>       Run only a single stage (${PIPELINE_STAGES.map((s) => s.name).join(', ')})
  --only <domain>      Restrict processing to one registrable domain (e.g. bolna.ai)
  --dry-run            Compute changes and print stats without writing /data/*.json or DB
  --force              Ignore stage TTLs and re-process records
  --offline            Zero network calls; replay cached pages & DNS records only
  --probe              Enable opt-in read-only SMTP RCPT checks (OFF by default)
  --finders            Enable third-party finders (Hunter/Prospeo) on unresolved founders only
  --max-credits <n>    Credit cap for --finders (default: 20)
  -h, --help           Show this help message`);
    process.exit(0);
  }

  if (typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile('.env.local');
    } catch {}
  }

  runPipeline(flags)
    .then((report) => {
      console.log(
        `\nPipeline finished in ${report.durationMs}ms (dryRun=${report.flags.dryRun}, offline=${report.flags.offline}): +${report.totals.added} added, ~${report.totals.updated} updated, =${report.totals.unchanged} unchanged, stale=${report.totals.stale}, credits=${report.creditsSpent}`
      );
    })
    .catch((err) => {
      console.error('\nPipeline failed:', err.message);
      process.exit(1);
    });
}
