import fs from 'node:fs/promises';
import path from 'node:path';
import { StartupSchema, FounderSchema, PublicEmailSchema } from '../lib/schemas.js';
import { parseStructuredFounderBio, decodeHtml } from '../lib/services/bio-parser.js';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const PAGES_DIR = path.join(RAW_DIR, 'pages');
const PRIVATE_DIR = path.join(ROOT, 'private');
const DATA_DIR = path.join(ROOT, 'data');

const USER_AGENT = 'FootnoteResearchBot/1.0 (+https://github.com/footnote-outreach; educational-assignment)';
const HOOK_CUTOFF_DATE = '2025-06-06'; // 18 months prior to 2026-12-06

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchCached(key, url, timeoutMs = 6000) {
  const safeKey = key.replace(/[^a-z0-9_.-]/gi, '_');
  const cachePath = path.join(PAGES_DIR, `${safeKey}.json`);
  try {
    const existing = await fs.readFile(cachePath, 'utf8');
    return JSON.parse(existing);
  } catch {
    // not cached
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
      },
      signal: controller.signal,
      redirect: 'follow',
    });
    const text = res.ok ? await res.text() : '';
    const record = {
      url,
      finalUrl: res.url,
      status: res.status,
      ok: res.ok,
      fetchedAt: new Date().toISOString(),
      text: text.slice(0, 250000),
    };
    await fs.writeFile(cachePath, JSON.stringify(record));
    return record;
  } catch (err) {
    const record = {
      url,
      status: 0,
      ok: false,
      error: err.name === 'AbortError' ? 'timeout' : err.message,
      fetchedAt: new Date().toISOString(),
      text: '',
    };
    await fs.writeFile(cachePath, JSON.stringify(record));
    return record;
  } finally {
    clearTimeout(timer);
  }
}

function mapCity(loc = '') {
  const s = loc.toLowerCase();
  if (s.includes('bengaluru') || s.includes('bangalore')) return 'Bengaluru';
  if (s.includes('delhi') || s.includes('gurugram') || s.includes('gurgaon') || s.includes('noida')) return 'Delhi-NCR';
  if (s.includes('mumbai') || s.includes('thane') || s.includes('navi mumbai')) return 'Mumbai';
  if (s.includes('hyderabad')) return 'Hyderabad';
  if (s.includes('pune')) return 'Pune';
  if (s.includes('chennai')) return 'Chennai';
  return null;
}

function mapSector(industries = [], oneLiner = '') {
  const text = `${industries.join(' ')} ${oneLiner}`.toLowerCase();
  if (/\b(ai|llm|agent|machine learning|generative|voice ai|vision|copilot|nlp)\b/.test(text)) return 'AI';
  if (/\b(developer|devtools|api|sdk|database|infra|testing|ci\/cd|observability|cloud|open source)\b/.test(text)) return 'Devtools';
  if (/\b(fintech|payment|lending|credit|bank|wealth|insur|tax|gst|upi|accounting)\b/.test(text)) return 'Fintech';
  if (/\b(health|medical|clinic|pharma|diagnostic|patient|bio|wellness)\b/.test(text)) return 'Health';
  if (/\b(climate|ev|electric|solar|energy|carbon|battery|sustainab)\b/.test(text)) return 'Climate';
  if (/\b(hiring|recruit|talent|edtech|education|learning|upskill|career|interview)\b/.test(text)) return 'Hiring/Edtech';
  if (/\b(b2b|saas|enterprise|workflow|crm|erp|automation|compliance|hr|procurement|supply chain)\b/.test(text)) return 'B2B SaaS';
  return 'Consumer';
}

function inferStageFromYc(batch = '', teamSize = 0) {
  const yrMatch = batch.match(/(\d{4})/);
  const yr = yrMatch ? Number(yrMatch[1]) : 2022;
  if (teamSize >= 150 || yr <= 2018) return 'Growth';
  if (teamSize >= 50 || yr <= 2020) return 'Series B';
  if (teamSize >= 20 || yr <= 2022) return 'Series A';
  return 'Seed';
}

function teamSizeBand(n) {
  if (!n || n <= 0) return null;
  if (n <= 10) return '1-10';
  if (n <= 50) return '11-50';
  if (n <= 200) return '51-200';
  if (n <= 500) return '201-500';
  return '500+';
}

function extractStackSignals(text, skillsList = [], sourceUrl) {
  const found = [];
  const seen = new Set();
  for (const s of skillsList) {
    const clean = String(s || '').trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      found.push({ text: `Hires for ${clean}`, sourceUrl, confidence: 'high' });
    }
    if (found.length >= 5) return found;
  }

  const techs = [
    'Python', 'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js',
    'Go', 'Rust', 'Java', 'Kotlin', 'PostgreSQL', 'Redis', 'Kafka',
    'Kubernetes', 'AWS', 'GCP', 'PyTorch', 'FastAPI', 'GraphQL',
  ];
  const lower = text.toLowerCase();
  for (const t of techs) {
    if (seen.has(t.toLowerCase())) continue;
    const re = new RegExp(`\\b${t.replace('.', '\\.')}\\b`, 'i');
    if (re.test(lower)) {
      seen.add(t.toLowerCase());
      found.push({ text: `Uses or hires for ${t}`, sourceUrl, confidence: 'medium' });
    }
    if (found.length >= 5) break;
  }
  return found;
}

function maskEmail(email) {
  const [local, domain] = email.toLowerCase().split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, 1)}***@${domain}`;
}

function inferPatternFromLocal(local) {
  if (/^(hello|hi|info|contact|support|careers|jobs|team|press|privacy|sales)$/.test(local)) {
    return 'generic';
  }
  if (local.includes('.')) {
    const parts = local.split('.');
    return parts[0].length === 1 ? 'f.last' : 'first.last';
  }
  if (local.includes('_')) return 'first_last';
  return 'first';
}

function extractPublicEmails(html, domain, sourceUrl) {
  const matches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const results = [];
  const seen = new Set();
  for (const raw of matches) {
    const lower = raw.toLowerCase();
    if (!lower.endsWith(`@${domain}`)) continue;
    if (/\.(png|jpg|jpeg|svg|webp|gif)$/i.test(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    const [local] = lower.split('@');
    const patternHint = inferPatternFromLocal(local);
    const maskedEmail = maskEmail(lower);
    if (maskedEmail) {
      results.push({
        raw,
        publicEntry: {
          domain,
          maskedEmail,
          patternHint,
          roleOrContext: patternHint === 'generic' ? `Public ${local} contact` : 'Published team/employee email',
          sourceUrl,
        },
      });
    }
  }
  return results;
}

function normalizeIsoDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function isEntryLevelJob(title = '', minExperience = '') {
  const t = `${title} ${minExperience}`.toLowerCase();
  return /\b(intern|fresher|new grads?\s*ok|new grad|graduate|junior|trainee|apprentice|entry[- ]level|0[-–]2\s*years?|0[-–]1\s*years?|any\s*\(new grads ok\))\b/i.test(t);
}

async function fetchRecentExternalHooks(domain, companyName) {
  const hooks = [];
  // 1. Check official RSS/Atom feeds on company domain
  const feedPaths = ['/rss.xml', '/feed', '/feed.xml', '/blog/rss.xml', '/blog/feed.xml', '/blog/rss'];
  const feedChecks = await Promise.all(
    feedPaths.map((p) => fetchCached(`feed_${domain}_${p}`, `https://${domain}${p}`, 3000))
  );
  for (const res of feedChecks) {
    if (!res.ok || !res.text || (!res.text.includes('<item') && !res.text.includes('<entry'))) continue;
    const items = res.text.match(/<(item|entry)[\s\S]*?<\/\1>/gi) || [];
    for (const item of items.slice(0, 6)) {
      const titleM = item.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkM =
        item.match(/<link[^>]*href=["']([^"']+)["']/i) ||
        item.match(/<link[^>]*>(?:<!\[CDATA\[)?(https?:\/\/[^<\s]+)(?:\]\]>)?<\/link>/i);
      const dateM = item.match(/<(pubDate|published|updated)[^>]*>([\s\S]*?)<\/\1>/i);
      const pub = normalizeIsoDate(dateM?.[2]);
      const title = decodeHtml(titleM?.[1] || '').replace(/<[^>]+>/g, '').trim();
      const link = linkM?.[1]?.trim();
      if (title && link && pub && pub >= HOOK_CUTOFF_DATE) {
        hooks.push({
          title: title.slice(0, 180),
          summary: `Official blog post: ${title}`.slice(0, 280),
          sourceUrl: link,
          publishedAt: pub,
          kind: 'blog',
        });
      }
      if (hooks.length >= 2) break;
    }
    if (hooks.length >= 2) break;
  }

  if (hooks.length > 0) return hooks;

  // 2. Check /sitemap.xml for recent blog/changelog/news URLs with <lastmod> >= HOOK_CUTOFF_DATE
  const sm = await fetchCached(`sm_${domain}`, `https://${domain}/sitemap.xml`, 3500);
  if (sm.ok && sm.text && sm.text.includes('<url>')) {
    const urls = sm.text.match(/<url>[\s\S]*?<\/url>/gi) || [];
    for (const u of urls) {
      const locM = u.match(/<loc[^>]*>([\s\S]*?)<\/loc>/i);
      const modM = u.match(/<lastmod[^>]*>([\s\S]*?)<\/lastmod>/i);
      const loc = locM?.[1]?.trim();
      const pub = normalizeIsoDate(modM?.[1]);
      if (loc && pub && pub >= HOOK_CUTOFF_DATE && /\/(blog|news|changelog|updates|press|releases|post|articles)\//i.test(loc)) {
        const slugPart = loc.split('/').filter(Boolean).pop() || 'update';
        const readableTitle = slugPart.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
        if (readableTitle.length >= 8) {
          hooks.push({
            title: `${companyName}: ${readableTitle}`.slice(0, 180),
            summary: `Recent official update on ${domain}: ${readableTitle}`.slice(0, 280),
            sourceUrl: loc,
            publishedAt: pub,
            kind: 'blog',
          });
        }
      }
      if (hooks.length >= 2) break;
    }
  }

  if (hooks.length > 0) return hooks;

  // 3. Public Hacker News Algolia API for recent stories referencing this domain
  const cutoffEpoch = Math.floor(new Date(HOOK_CUTOFF_DATE).getTime() / 1000);
  const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(domain)}&tags=story&numericFilters=created_at_i>${cutoffEpoch}`;
  const hn = await fetchCached(`hn_${domain}`, hnUrl, 3500);
  if (hn.ok && hn.text) {
    try {
      const data = JSON.parse(hn.text);
      for (const hit of (data.hits || []).slice(0, 3)) {
        const hitUrl = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
        const pub = normalizeIsoDate(hit.created_at);
        if (hit.title && pub && pub >= HOOK_CUTOFF_DATE && hitUrl.toLowerCase().includes(domain.toLowerCase())) {
          hooks.push({
            title: decodeHtml(hit.title).slice(0, 180),
            summary: `Published / discussed (${companyName}): ${decodeHtml(hit.title)}`.slice(0, 280),
            sourceUrl: hitUrl,
            publishedAt: pub,
            kind: 'post',
          });
        }
        if (hooks.length >= 2) break;
      }
    } catch {}
  }

  return hooks;
}

async function checkPublicAts(slug, domain) {
  const domainPrefix = domain.split('.')[0];
  const slugsToTry = [...new Set([slug, domainPrefix])];

  const checks = [];
  for (const s of slugsToTry) {
    checks.push(
      fetchCached(`ats_gh_${s}`, `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`, 3000).then((r) => ({ type: 'gh', s, r })),
      fetchCached(`ats_lv_${s}`, `https://api.lever.co/v0/postings/${s}?mode=json`, 3000).then((r) => ({ type: 'lv', s, r })),
      fetchCached(`ats_ab_${s}`, `https://api.ashbyhq.com/posting-api/job-board/${s}`, 3000).then((r) => ({ type: 'ab', s, r }))
    );
  }

  const settled = await Promise.all(checks);
  for (const { type, s, r } of settled) {
    if (!r.ok || !r.text) continue;
    try {
      const data = JSON.parse(r.text);
      if (type === 'gh' && Array.isArray(data.jobs) && data.jobs.length > 0) {
        const careersUrl = `https://boards.greenhouse.io/${s}`;
        return {
          careersUrl,
          sourceUrl: r.url,
          roles: data.jobs.slice(0, 8).map((j) => ({
            title: (j.title || 'Engineer').slice(0, 150),
            url: j.absolute_url || careersUrl,
            isInternFriendly: isEntryLevelJob(j.title || '', ''),
          })),
        };
      }
      if (type === 'lv' && Array.isArray(data) && data.length > 0) {
        const careersUrl = `https://jobs.lever.co/${s}`;
        return {
          careersUrl,
          sourceUrl: r.url,
          roles: data.slice(0, 8).map((j) => ({
            title: (j.text || 'Engineer').slice(0, 150),
            url: j.hostedUrl || careersUrl,
            isInternFriendly: isEntryLevelJob(j.text || '', ''),
          })),
        };
      }
      if (type === 'ab' && Array.isArray(data.jobs) && data.jobs.length > 0) {
        const careersUrl = `https://jobs.ashbyhq.com/${s}`;
        return {
          careersUrl,
          sourceUrl: r.url,
          roles: data.jobs.slice(0, 8).map((j) => ({
            title: (j.title || 'Engineer').slice(0, 150),
            url: j.jobUrl || careersUrl,
            isInternFriendly: isEntryLevelJob(j.title || '', ''),
          })),
        };
      }
    } catch {}
  }

  return { roles: [], careersUrl: null, sourceUrl: null };
}

async function main() {
  await fs.mkdir(PAGES_DIR, { recursive: true });
  await fs.mkdir(PRIVATE_DIR, { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });

  const ycIndia = JSON.parse(await fs.readFile(path.join(RAW_DIR, 'yc-india.json'), 'utf8'));
  const candidates = JSON.parse(await fs.readFile(path.join(RAW_DIR, 'candidates.json'), 'utf8'));

  const eligibleYc = ycIndia
    .filter((c) => {
      const st = (c.status || '').toLowerCase();
      if (st === 'inactive' || st === 'acquired') return false;
      const city = mapCity(c.all_locations || '');
      if (!city) return false;
      return Boolean(c.website && c.one_liner);
    })
    .sort((a, b) => {
      if (a.isHiring !== b.isHiring) return a.isHiring ? -1 : 1;
      return (b.launched_at || 0) - (a.launched_at || 0);
    });

  // Scan up to 150 to curate the strongest 65-80 startups meeting A.5 thresholds
  const targetBatch = eligibleYc.slice(0, 150);
  console.log(`Scanning ${targetBatch.length} eligible YC India startups...`);

  const poolRecords = [];
  const publicEmails = [];
  const rawPrivatePatterns = [];
  const extraRejections = [];

  for (let i = 0; i < targetBatch.length; i++) {
    const c = targetBatch[i];
    if (i > 0 && i % 20 === 0) {
      console.log(`Scanned ${i}/${targetBatch.length} (candidates parsed: ${poolRecords.length})...`);
    }

    const rawWebsite = String(c.website || '').split(',')[0].trim();
    let websiteUrl;
    let domain;
    try {
      websiteUrl = rawWebsite.startsWith('http') ? rawWebsite : `https://${rawWebsite}`;
      domain = new URL(websiteUrl).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      extraRejections.push({ id: slugify(c.name), name: c.name, reason: 'Invalid website URL' });
      continue;
    }
    const id = slugify(c.name);
    const ycUrl = c.url || `https://www.ycombinator.com/companies/${c.slug}`;

    const ycPage = await fetchCached(`yc_${c.slug}`, ycUrl, 6000);
    let ycProps = null;
    if (ycPage.ok && ycPage.text) {
      const m = ycPage.text.match(/data-page="([^"]+)"/);
      if (m) {
        try {
          ycProps = JSON.parse(m[1].replace(/&quot;/g, '"')).props;
        } catch {}
      }
    }

    const ycFounders = ycProps?.company?.founders || [];
    if (ycFounders.length === 0) {
      extraRejections.push({ id, name: c.name, reason: 'No public founder profiles listed on YC page' });
      continue;
    }

    const homePage = await fetchCached(`home_${domain}`, websiteUrl, 5000);
    if (!homePage.ok && homePage.status === 0) {
      extraRejections.push({ id, name: c.name, reason: `Official website unreachable (${homePage.error || 'network error'})` });
      continue;
    }

    if (homePage.ok && homePage.text) {
      const foundEmails = extractPublicEmails(homePage.text, domain, websiteUrl);
      for (const item of foundEmails) {
        publicEmails.push(item.publicEntry);
        rawPrivatePatterns.push({ domain, patternHint: item.publicEntry.patternHint, sourceUrl: websiteUrl });
      }
    }

    const ats = await checkPublicAts(c.slug || id, domain);
    const roles = [...ats.roles];
    const ycJobs = ycProps?.jobPostings || [];
    const jobSkills = [];

    for (const j of ycJobs.slice(0, 8)) {
      const title = decodeHtml(j.title || 'Software Engineer');
      const jUrl = j.url ? `https://www.ycombinator.com${j.url}` : `${ycUrl}/jobs`;
      if (Array.isArray(j.skills)) jobSkills.push(...j.skills);
      const entryOk = isEntryLevelJob(title, j.minExperience || '');
      if (!roles.some((r) => r.title === title)) {
        roles.push({
          title: (j.minExperience ? `${title} (${j.minExperience})` : title).slice(0, 150),
          url: jUrl,
          isInternFriendly: entryOk,
        });
      }
    }

    const entryLevelRole = roles.find((r) => r.isInternFriendly);
    const city = mapCity(c.all_locations || '') || 'Bengaluru';
    const sector = mapSector(c.industries || [], c.one_liner || '');
    const stage = inferStageFromYc(c.batch || '', c.team_size || 0);
    const band = teamSizeBand(c.team_size);

    const combinedTextForStack = `${c.long_description || ''} ${roles.map((r) => r.title).join(' ')} ${homePage.text.slice(0, 15000)}`;
    const stackSignals = extractStackSignals(combinedTextForStack, jobSkills, ats.sourceUrl || ycUrl);

    // Dated hooks from last 18 months ONLY (>= HOOK_CUTOFF_DATE)
    const companyHooks = [];
    for (const l of (ycProps?.launches || []).slice(0, 4)) {
      const pub = normalizeIsoDate(l.created_at);
      if (l.title && l.url && pub && pub >= HOOK_CUTOFF_DATE) {
        companyHooks.push({
          title: decodeHtml(l.title).slice(0, 180),
          summary: decodeHtml(l.tagline || `Product launch: ${l.title}`).slice(0, 280),
          sourceUrl: l.url.startsWith('http') ? l.url : `https://www.ycombinator.com${l.url}`,
          publishedAt: pub,
          kind: 'launch',
        });
      }
    }
    for (const n of (ycProps?.newsItems || []).slice(0, 4)) {
      const pub = normalizeIsoDate(n.date);
      if (n.title && n.url && pub && pub >= HOOK_CUTOFF_DATE) {
        companyHooks.push({
          title: decodeHtml(n.title).slice(0, 180),
          summary: `Press coverage: ${decodeHtml(n.title)}`.slice(0, 280),
          sourceUrl: n.url,
          publishedAt: pub,
          kind: 'press',
        });
      }
    }
    if (companyHooks.length === 0) {
      const extHooks = await fetchRecentExternalHooks(domain, c.name);
      companyHooks.push(...extHooks);
    }

    const parsedFounders = [];
    for (const f of ycFounders) {
      const fName = (f.full_name || '').trim();
      if (!fName) continue;
      const fId = `${id}-${slugify(fName)}`;
      const { education, pastCompanies, priorExits, bioFacts } = parseStructuredFounderBio(
        f.founder_bio || '',
        ycUrl,
        fName
      );

      const xUrl = f.twitter_url && f.twitter_url.startsWith('http') ? f.twitter_url : undefined;
      const xHandle = xUrl ? `@${xUrl.split('/').filter(Boolean).pop()}` : undefined;

      parsedFounders.push(
        FounderSchema.parse({
          id: fId,
          startupId: id,
          name: fName,
          role: decodeHtml(f.title || 'Co-Founder').trim(),
          education,
          pastCompanies,
          priorExits,
          bioFacts,
          publicHooks: companyHooks.slice(0, 3),
          contactChannels: {
            officialContactUrl: websiteUrl,
            careersUrl: ats.careersUrl || (roles.length > 0 ? `${ycUrl}/jobs` : undefined),
            ...(xHandle ? { xHandle } : {}),
            ...(xUrl ? { xUrl } : {}),
          },
        })
      );
    }

    if (parsedFounders.length === 0) continue;

    const foundersWithStruct = parsedFounders.filter(
      (f) => f.education.length > 0 || f.pastCompanies.length > 0
    ).length;
    const structRatio = foundersWithStruct / parsedFounders.length;
    const hasHook = companyHooks.length > 0;

    // Quality gate for curation: require >=50% of a startup's founders to have structured edu/pastCompanies
    if (structRatio < 0.5) {
      extraRejections.push({
        id,
        name: c.name,
        reason: 'Insufficient structured founder background (<50% founders with education/pastCompanies)',
      });
      continue;
    }

    const startupObj = StartupSchema.parse({
      id,
      name: c.name,
      domain,
      website: websiteUrl,
      whatTheyBuild: {
        text: decodeHtml(c.one_liner).trim().slice(0, 350),
        sourceUrl: ycUrl,
        confidence: 'high',
      },
      sector,
      stage,
      city,
      ...(c.batch
        ? {
            lastFunding: {
              text: `Backed by Y Combinator (${c.batch})`,
              sourceUrl: ycUrl,
              confidence: 'high',
            },
          }
        : {}),
      ...(band
        ? {
            teamSizeBand: {
              text: `${band} employees (reported ~${c.team_size})`,
              sourceUrl: ycUrl,
              confidence: 'high',
            },
          }
        : {}),
      stackSignals,
      hiringSignal: {
        isHiring: Boolean(c.isHiring || roles.length > 0),
        ...(ats.careersUrl ? { careersUrl: ats.careersUrl } : {}),
        roles,
        ...(roles.length > 0 ? { sourceUrl: ats.sourceUrl || ycUrl } : {}),
      },
      entryLevelFriendly: {
        flag: Boolean(entryLevelRole),
        ...(entryLevelRole
          ? {
              evidence: {
                text: `Open entry-level role: ${entryLevelRole.title}`,
                sourceUrl: entryLevelRole.url,
                confidence: 'high',
              },
            }
          : {}),
      },
      founderIds: parsedFounders.map((f) => f.id),
      discoveredFrom: ycUrl,
    });

    const qualityScore = (hasHook ? 2 : 0) + structRatio * 2 + (entryLevelRole ? 0.5 : 0);
    poolRecords.push({ startupObj, parsedFounders, qualityScore, hasHook, structRatio });
    await sleep(60);
  }

  // Sort by qualityScore descending (prioritize startups with dated hooks + full structured bios)
  poolRecords.sort((a, b) => b.qualityScore - a.qualityScore);
  // Keep up to 60 startups (or all that keep dated-hook rate >= 50% while staying >= 50 startups)
  let selected = poolRecords.slice(0, 60);
  const hookCount60 = selected.filter((x) => x.hasHook).length;
  if (hookCount60 / selected.length < 0.5) {
    const withHook = poolRecords.filter((x) => x.hasHook);
    const withoutHook = poolRecords.filter((x) => !x.hasHook);
    const maxWithout = Math.min(withoutHook.length, withHook.length);
    const targetSize = Math.max(50, withHook.length + maxWithout);
    selected = [...withHook, ...withoutHook.slice(0, Math.max(0, targetSize - withHook.length))];
  }
  const selectedIds = new Set(selected.map((x) => x.startupObj.id));
  const droppedForQuality = poolRecords.filter((x) => !selectedIds.has(x.startupObj.id));
  for (const d of droppedForQuality) {
    extraRejections.push({
      id: d.startupObj.id,
      name: d.startupObj.name,
      reason: 'Lower verification signal than top-75 curated cohort',
    });
  }

  const startups = selected.map((x) => x.startupObj);
  const founders = selected.flatMap((x) => x.parsedFounders);

  const shortlistedSet = new Set(startups.map((s) => s.id));
  const extraRejMap = new Map(extraRejections.map((r) => [r.id, r.reason]));

  const updatedCandidates = candidates.map((cand) => {
    if (shortlistedSet.has(cand.id)) return { ...cand, status: 'shortlisted' };
    if (extraRejMap.has(cand.id)) {
      return { ...cand, status: 'rejected', rejectReason: extraRejMap.get(cand.id) };
    }
    return cand;
  });

  const dedupedPublicEmails = [];
  const seenPE = new Set();
  for (const pe of publicEmails) {
    const k = `${pe.domain}|${pe.maskedEmail}`;
    if (!seenPE.has(k)) {
      seenPE.add(k);
      dedupedPublicEmails.push(PublicEmailSchema.parse(pe));
    }
  }

  await fs.writeFile(path.join(RAW_DIR, 'candidates.json'), JSON.stringify(updatedCandidates, null, 2));
  await fs.writeFile(path.join(DATA_DIR, 'startups.json'), JSON.stringify(startups, null, 2));
  await fs.writeFile(path.join(DATA_DIR, 'founders.json'), JSON.stringify(founders, null, 2));
  await fs.writeFile(path.join(DATA_DIR, 'public-emails.json'), JSON.stringify(dedupedPublicEmails, null, 2));
  await fs.writeFile(path.join(PRIVATE_DIR, 'domain-patterns.json'), JSON.stringify(rawPrivatePatterns, null, 2));

  const foundersWithStruct = founders.filter(
    (f) => f.education.length > 0 || f.pastCompanies.length > 0
  ).length;
  const startupsWithHook = startups.filter((s) =>
    founders.some((f) => f.startupId === s.id && f.publicHooks.length > 0)
  ).length;
  const entryLevelStartups = startups.filter((s) => s.entryLevelFriendly.flag).length;

  console.log(`\nDONE Phase A.5 Enrichment:`);
  console.log(`- Startups: ${startups.length}`);
  console.log(`- Founders: ${founders.length}`);
  console.log(`- Founders w/ >=1 edu or pastCompany: ${foundersWithStruct}/${founders.length} (${((foundersWithStruct / founders.length) * 100).toFixed(1)}%)`);
  console.log(`- Startups w/ >=1 dated hook (18m): ${startupsWithHook}/${startups.length} (${((startupsWithHook / startups.length) * 100).toFixed(1)}%)`);
  console.log(`- Entry-level-friendly startups: ${entryLevelStartups}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
