import fs from 'node:fs/promises';
import path from 'node:path';
import { hashContent, isWithinTtl } from '../../lib/services/pipeline-core.js';

export const USER_AGENT =
  'FootnoteResearchBot/1.0 (+https://github.com/footnote-outreach; educational-assignment)';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function readJsonSafe(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

export async function writeJsonIfChanged(filePath, data, { dryRun = false } = {}) {
  const nextStr = `${JSON.stringify(data, null, 2)}\n`;
  let prevStr = null;
  try {
    prevStr = await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  if (prevStr !== null && prevStr.replace(/\r\n/g, '\n') === nextStr) {
    return false;
  }
  if (dryRun) return true;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, nextStr, 'utf8');
  return true;
}

export async function fetchCached(
  key,
  url,
  {
    cacheDir,
    ttlDays = 7,
    offline = false,
    force = false,
    dryRun = false,
    timeoutMs = 6000,
    accept = 'text/html,application/json,text/plain;q=0.9,*/*;q=0.8',
    fetchImpl = globalThis.fetch,
    now = new Date(),
  }
) {
  await fs.mkdir(cacheDir, { recursive: true });
  const safeKey = String(key).replace(/[^a-z0-9_.-]/gi, '_');
  const cachePath = path.join(cacheDir, `${safeKey}.json`);
  const prev = await readJsonSafe(cachePath, null);

  if (prev) {
    const within = isWithinTtl(prev.fetchedAt, ttlDays, now, force);
    if (offline || within) {
      return {
        ...prev,
        contentHash: prev.contentHash || hashContent(prev.text || ''),
        fromCache: true,
        changed: false,
      };
    }
  }

  if (offline) {
    return {
      url,
      finalUrl: url,
      status: 0,
      ok: false,
      offlineMiss: true,
      fetchedAt: null,
      text: '',
      contentHash: hashContent(''),
      fromCache: false,
      changed: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
      },
      signal: controller.signal,
      redirect: 'follow',
    });
    const text = res.ok ? (await res.text()).slice(0, 250000) : '';
    const contentHash = hashContent(text);
    const prevHash = prev?.contentHash || (prev ? hashContent(prev.text || '') : null);
    const record = {
      url,
      finalUrl: res.url || url,
      status: res.status,
      ok: res.ok,
      fetchedAt: now.toISOString(),
      contentHash,
      text,
    };
    if (!dryRun) {
      await fs.writeFile(cachePath, JSON.stringify(record));
    }
    return {
      ...record,
      fromCache: false,
      changed: prevHash !== contentHash,
    };
  } catch (err) {
    const record = {
      url,
      finalUrl: url,
      status: 0,
      ok: false,
      error: err?.name === 'AbortError' ? 'timeout' : err?.message || 'fetch error',
      fetchedAt: now.toISOString(),
      contentHash: hashContent(''),
      text: '',
    };
    if (!dryRun) {
      await fs.writeFile(cachePath, JSON.stringify(record));
    }
    return {
      ...record,
      fromCache: false,
      changed: Boolean(prev && prev.text),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parse robots.txt text into disallow prefixes, crawlDelayMs, and sitemap URLs.
 */
export function parseRobotsTxt(robotsText = '') {
  const lines = String(robotsText || '').split(/\r?\n/);
  const disallows = [];
  const allows = [];
  const sitemaps = [];
  let crawlDelayMs = 350;
  let activeSection = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (directive === 'sitemap') {
      if (value) sitemaps.push(value);
      continue;
    }
    if (directive === 'user-agent') {
      const ua = value.toLowerCase();
      activeSection = ua === '*' || ua.includes('footnoteresearchbot');
      continue;
    }
    if (!activeSection) continue;
    if (directive === 'disallow' && value) {
      disallows.push(value);
    } else if (directive === 'allow' && value) {
      allows.push(value);
    } else if (directive === 'crawl-delay') {
      const sec = Number(value);
      if (Number.isFinite(sec) && sec > 0) {
        crawlDelayMs = Math.min(3000, Math.max(350, sec * 1000));
      }
    }
  }

  return { disallows, allows, sitemaps, crawlDelayMs };
}

export function isPathAllowedByRobots(pathname, parsedRobots) {
  if (!parsedRobots) return true;
  const p = pathname.startsWith('/') ? pathname : `/${pathname}`;
  let longestAllow = -1;
  let longestDisallow = -1;
  for (const a of parsedRobots.allows || []) {
    if (a && p.startsWith(a) && a.length > longestAllow) longestAllow = a.length;
  }
  for (const d of parsedRobots.disallows || []) {
    if (d === '/' && p.length > 0 && d.length > longestDisallow) longestDisallow = d.length;
    else if (d && p.startsWith(d) && d.length > longestDisallow) longestDisallow = d.length;
  }
  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}
