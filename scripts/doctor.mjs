import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const ENV_KEYS = [
  'DATABASE_URL',
  'SESSION_SECRET',
  'BREVO_API_KEY',
  'BREVO_SENDER_EMAIL',
  'BREVO_SENDER_NAME',
  'TEST_RECIPIENT_EMAIL',
  'NEXT_PUBLIC_REMOVAL_EMAIL',
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
  'ENABLE_OLLAMA_POLISH',
];

async function main() {
  console.log('=== Footnote Doctor ===\nEnvironment variables (configured: true/false):');
  for (const k of ENV_KEYS) {
    console.log(`  ${k}: ${Boolean(process.env[k])}`);
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.log('\nDatabase: keyless local mode (DATABASE_URL not set).');
    return;
  }

  try {
    const sql = neon(dbUrl);
    await sql`SELECT 1`;
    console.log('\nNeon connection: OK');

    const migrationFiles = (await fs.readdir(path.join(process.cwd(), 'db', 'migrations')))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    try {
      const applied = await sql`SELECT version, applied_at FROM schema_migrations ORDER BY version`;
      const appliedSet = new Set(applied.map((r) => r.version));
      console.log('Migrations:');
      for (const f of migrationFiles) {
        console.log(`  ${f}: ${appliedSet.has(f) ? 'applied' : 'PENDING'}`);
      }
    } catch {
      console.log('Migrations: schema_migrations table not found (run `npm run db:migrate`).');
    }
  } catch (err) {
    console.log(`\nNeon connection: FAILED (${err.message})`);
  }
}

main();
