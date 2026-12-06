import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('DATABASE_URL not set; local adapter seeds directly from /data/*.json.');
    return;
  }

  const sql = neon(url);
  const startups = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'startups.json'), 'utf8'));
  const founders = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'founders.json'), 'utf8'));
  const bench = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'email-benchmark.json'), 'utf8'));

  for (const s of startups) {
    await sql`
      INSERT INTO startups (id, data) VALUES (${s.id}, ${JSON.stringify(s)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data
    `;
  }

  for (const f of founders) {
    await sql`
      INSERT INTO founders (id, startup_id, data) VALUES (${f.id}, ${f.startupId}, ${JSON.stringify(f)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET startup_id = EXCLUDED.startup_id, data = EXCLUDED.data
    `;
  }

  for (const e of bench.entries || []) {
    await sql`
      INSERT INTO email_evidence (founder_id, masked_email, outcome, evidence, checked_at)
      VALUES (${e.founderId}, ${e.maskedEmail}, ${e.outcome}, ${JSON.stringify(e)}::jsonb, ${e.checkedAt}::timestamptz)
      ON CONFLICT (founder_id) DO UPDATE SET
        masked_email = EXCLUDED.masked_email,
        outcome = EXCLUDED.outcome,
        evidence = EXCLUDED.evidence,
        checked_at = EXCLUDED.checked_at
    `;
  }

  console.log(`Seeded ${startups.length} startups, ${founders.length} founders, ${(bench.entries || []).length} email_evidence rows into Neon.`);
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
