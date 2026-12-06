import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { seedToPostgres } from './pipeline/stages/07-seed.mjs';

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env.local');
  } catch {}
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('DATABASE_URL not set; local adapter seeds directly from /data/*.json.');
    return;
  }

  const sql = neon(url);
  const res = await seedToPostgres({
    dataDir: path.join(process.cwd(), 'data'),
    sqlClient: (text, params = []) => sql.query(text, params),
  });
  console.log(`Seeded Postgres safely (${res.updated} upserted, ${res.stale} marked inactive). User tables untouched.`);
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
