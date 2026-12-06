import { createLocalRepo } from './local.js';
import { createNeonRepo } from './neon.js';

/**
 * Returns the active repository adapter.
 * Uses Neon if DATABASE_URL is configured and reachable; otherwise degrades cleanly to local in-memory mode.
 */
export async function getRepo() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    return createLocalRepo({ degraded: false });
  }
  try {
    const neonRepo = createNeonRepo(dbUrl);
    await neonRepo.ping();
    return neonRepo;
  } catch {
    return createLocalRepo({ degraded: true });
  }
}
