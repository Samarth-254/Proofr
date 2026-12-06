import { createLocalRepo } from './local.js';
import { createNeonRepo } from './neon.js';

let cachedNeonRepo = null;
let cachedNeonUrl = null;
let neonFailedUntil = 0;

/**
 * Returns the active repository adapter without per-request ping overhead.
 * Caches the Neon client and falls back cleanly to local mode if Neon fails.
 */
export async function getRepo() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    return createLocalRepo({ degraded: false });
  }
  if (Date.now() < neonFailedUntil) {
    return createLocalRepo({ degraded: true });
  }
  if (!cachedNeonRepo || cachedNeonUrl !== dbUrl) {
    try {
      const repo = createNeonRepo(dbUrl);
      await repo.ping();
      cachedNeonRepo = repo;
      cachedNeonUrl = dbUrl;
    } catch {
      neonFailedUntil = Date.now() + 30_000;
      return createLocalRepo({ degraded: true });
    }
  }
  return cachedNeonRepo;
}
