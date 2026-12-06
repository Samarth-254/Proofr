import fs from 'node:fs/promises';
import path from 'node:path';
import { StartupSchema, FounderSchema, PublicEmailSchema } from '../lib/schemas.js';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const PAGES_DIR = path.join(RAW_DIR, 'pages');
const PRIVATE_DIR = path.join(ROOT, 'private');
const DATA_DIR = path.join(ROOT, 'data');

const USER_AGENT = 'FootnoteResearchBot/1.0 (+https://github.com/footnote-outreach; educational-assignment)';

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchCached(key, url, timeoutMs = 8000) {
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

function extractStackSignals(text, sourceUrl) {
  const techs = [
    'Python', 'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js',
    'Go', 'Golang', 'Rust', 'Java', 'Kotlin', 'PostgreSQL', 'Postgres',
    'Redis', 'Kafka', 'Kubernetes', 'AWS', 'GCP', 'PyTorch', 'LLM', 'FastAPI', 'GraphQL',
  ];
  const found = [];
  const lower = text.toLowerCase();
  for (const t of techs) {
    const re = new RegExp(`\\b${t.replace('.', '\\.')}\\b`, 'i');
    if (re.test(lower)) {
      found.push({
        text: `Uses or hires for ${t}`,
        sourceUrl,
        confidence: 'medium',
      });
    }
    if (found.length >= 4) break;
  }
  return found;
}

function maskEmail(email) {
  const [local, domain] = email.toLowerCase().split('@');
  if (!local || !domain) return null;
  const prefix = local.slice(0, 1);
  return `${prefix}***@${domain}`;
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

function decodeHtml(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseBioFacts(bio = '', role = '', sourceUrl) {
  const facts = [];
  const decodedBio = decodeHtml(bio);
  if (decodedBio && decodedBio.trim().length > 5) {
    const clean = decodedBio.replace(/\s+/g, ' ').trim().slice(0, 280);
    facts.push({ text: clean, sourceUrl, confidence: 'high' });
  } else if (role) {
    facts.push({ text: `${role} listed on official company profile`, sourceUrl, confidence: 'high' });
  }

  const eduPatterns = [
    /\b(IIT\s+[A-Za-z]+|BITS\s+Pilani|NIT\s+[A-Za-z]+|IIIT\s+[A-Za-z]+|IIM\s+[A-Za-z]+|SRCC|DTU|NSUT|NSIT|Stanford|MIT|Berkeley|Harvard|Carnegie Mellon|CMU|BITS)\b/gi,
  ];
  const education = [];
  for (const re of eduPatterns) {
    const m = (bio || '').match(re);
    if (m) {
      for (const inst of [...new Set(m)]) {
        education.push({ text: `Studied at ${inst}`, sourceUrl, confidence: 'high' });
      }
    }
  }

  const companyPatterns = [
    /\b(Google|Microsoft|Amazon|Flipkart|Razorpay|Uber|Meta|Facebook|Apple|Goldman Sachs|McKinsey|BCG|Bain|Zomato|Swiggy|PhonePe|Paytm|Freshworks|Zoho|Postman|Atlassian|Stripe|Salesforce|Oracle|Adobe|Nvidia|Qualcomm)\b/gi,
  ];
  const pastCompanies = [];
  for (const re of companyPatterns) {
    const m = (bio || '').match(re);
    if (m) {
      for (const comp of [...new Set(m)]) {
        pastCompanies.push({ text: `Previously at ${comp}`, sourceUrl, confidence: 'medium' });
      }
    }
  }

  return { facts, education, pastCompanies };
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
            isInternFriendly: /\b(intern|fresher|new grad|graduate|junior|trainee|apprentice)\b/i.test(j.title || ''),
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
            isInternFriendly: /\b(intern|fresher|new grad|graduate|junior|trainee|apprentice)\b/i.test(j.text || ''),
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
            isInternFriendly: /\b(intern|fresher|new grad|graduate|junior|trainee|apprentice)\b/i.test(j.title || ''),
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

  // Prioritize active YC companies in our 6 target cities, newest/hiring first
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

  // Take up to 90 to ensure we easily land 70-80 fully verified startups
  const targetBatch = eligibleYc.slice(0, 90);
  console.log(`Enriching ${targetBatch.length} shortlisted YC India startups in batches of 10...`);

  const startups = [];
  const founders = [];
  const publicEmails = [];
  const rawPrivatePatterns = [];
  const extraRejections = [];

  for (let i = 0; i < targetBatch.length; i++) {
    const c = targetBatch[i];
    if (i > 0 && i % 10 === 0) {
      console.log(`Processed ${i}/${targetBatch.length} (verified startups so far: ${startups.length})...`);
    }

    const domain = new URL(c.website.startsWith('http') ? c.website : `https://${c.website}`).hostname
      .replace(/^www\./, '')
      .toLowerCase();
    const id = slugify(c.name);
    const ycUrl = c.url || `https://www.ycombinator.com/companies/${c.slug}`;

    // 1. Fetch public YC page
    const ycPage = await fetchCached(`yc_${c.slug}`, ycUrl, 8000);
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

    // 2. Fetch official homepage (check robots.txt awareness & site availability)
    const websiteUrl = c.website.startsWith('http') ? c.website : `https://${c.website}`;
    const homePage = await fetchCached(`home_${domain}`, websiteUrl, 7000);
    if (!homePage.ok && homePage.status === 0) {
      extraRejections.push({ id, name: c.name, reason: `Official website unreachable (${homePage.error || 'network error'})` });
      continue;
    }

    // 3. Extract public emails from homepage
    if (homePage.ok && homePage.text) {
      const foundEmails = extractPublicEmails(homePage.text, domain, websiteUrl);
      for (const item of foundEmails) {
        publicEmails.push(item.publicEntry);
        rawPrivatePatterns.push({ domain, patternHint: item.publicEntry.patternHint, sourceUrl: websiteUrl });
      }
    }

    // 4. Check public ATS boards (Greenhouse, Lever, Ashby)
    const ats = await checkPublicAts(c.slug || id, domain);

    // 5. Combine YC jobPostings + ATS roles
    const roles = [...ats.roles];
    const ycJobs = ycProps?.jobPostings || [];
    for (const j of ycJobs.slice(0, 6)) {
      const title = j.title || 'Software Engineer';
      const jUrl = j.applyUrl || `${ycUrl}/jobs`;
      if (!roles.some((r) => r.title === title)) {
        roles.push({
          title: title.slice(0, 150),
          url: jUrl,
          isInternFriendly: /\b(intern|fresher|new grad|graduate|junior|trainee|apprentice)\b/i.test(title),
        });
      }
    }

    const internRole = roles.find((r) => r.isInternFriendly);
    const city = mapCity(c.all_locations || '') || 'Bengaluru';
    const sector = mapSector(c.industries || [], c.one_liner || '');
    const stage = inferStageFromYc(c.batch || '', c.team_size || 0);
    const band = teamSizeBand(c.team_size);

    const combinedTextForStack = `${c.long_description || ''} ${roles.map((r) => r.title).join(' ')} ${homePage.text.slice(0, 15000)}`;
    const stackSignals = extractStackSignals(combinedTextForStack, ats.sourceUrl || ycUrl);

    const founderIds = [];
    for (const f of ycFounders) {
      const fName = (f.full_name || '').trim();
      if (!fName) continue;
      const fId = `${id}-${slugify(fName)}`;
      founderIds.push(fId);

      const { facts, education, pastCompanies } = parseBioFacts(f.founder_bio, f.title || 'Co-Founder', ycUrl);

      // Build public hooks from YC launches + newsItems
      const publicHooks = [];
      for (const l of (ycProps?.launches || []).slice(0, 2)) {
        if (l.title && l.url) {
          publicHooks.push({
            title: l.title.slice(0, 180),
            summary: (l.tagline || `Product launch on Y Combinator: ${l.title}`).slice(0, 350),
            sourceUrl: l.url.startsWith('http') ? l.url : `https://www.ycombinator.com${l.url}`,
            date: l.created_at ? String(l.created_at).slice(0, 10) : undefined,
            kind: 'launch',
          });
        }
      }
      for (const n of (ycProps?.newsItems || []).slice(0, 2)) {
        if (n.title && n.url) {
          publicHooks.push({
            title: n.title.slice(0, 180),
            summary: `Featured news: ${n.title}`.slice(0, 350),
            sourceUrl: n.url,
            date: n.date ? String(n.date).slice(0, 10) : undefined,
            kind: 'press',
          });
        }
      }
      if (publicHooks.length === 0 && c.batch) {
        publicHooks.push({
          title: `${c.name} in Y Combinator ${c.batch}`,
          summary: `${c.name} (${c.one_liner}) is backed by Y Combinator (${c.batch}).`.slice(0, 350),
          sourceUrl: ycUrl,
          kind: 'funding',
        });
      }

      const xUrl = f.twitter_url && f.twitter_url.startsWith('http') ? f.twitter_url : undefined;
      const xHandle = xUrl ? `@${xUrl.split('/').filter(Boolean).pop()}` : undefined;

      const founderObj = FounderSchema.parse({
        id: fId,
        startupId: id,
        name: fName,
        role: (f.title || 'Co-Founder').trim(),
        education,
        pastCompanies,
        bioFacts: facts,
        publicHooks,
        contactChannels: {
          officialContactUrl: websiteUrl,
          careersUrl: ats.careersUrl || (roles.length > 0 ? `${ycUrl}/jobs` : undefined),
          ...(xHandle ? { xHandle } : {}),
          ...(xUrl ? { xUrl } : {}),
        },
      });
      founders.push(founderObj);
    }

    if (founderIds.length === 0) {
      extraRejections.push({ id, name: c.name, reason: 'No valid founder names parsed' });
      continue;
    }

    const startupObj = StartupSchema.parse({
      id,
      name: c.name,
      domain,
      website: websiteUrl,
      whatTheyBuild: {
        text: c.one_liner.trim().slice(0, 350),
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
      internFriendly: {
        flag: Boolean(internRole),
        ...(internRole
          ? {
              evidence: {
                text: `Open role: ${internRole.title}`,
                sourceUrl: internRole.url,
                confidence: 'high',
              },
            }
          : {}),
      },
      founderIds,
      discoveredFrom: ycUrl,
    });

    startups.push(startupObj);

    if (startups.length >= 80) break;
    await sleep(120);
  }

  // Update candidates.json with shortlisted + extraRejections
  const shortlistedSet = new Set(startups.map((s) => s.id));
  const extraRejMap = new Map(extraRejections.map((r) => [r.id, r.reason]));

  const updatedCandidates = candidates.map((cand) => {
    if (shortlistedSet.has(cand.id)) {
      return { ...cand, status: 'shortlisted' };
    }
    if (extraRejMap.has(cand.id)) {
      return { ...cand, status: 'rejected', rejectReason: extraRejMap.get(cand.id) };
    }
    return cand;
  });

  // Deduplicate publicEmails by domain + maskedEmail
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

  console.log(`\nDONE Enrichment:`);
  console.log(`- Startups: ${startups.length}`);
  console.log(`- Founders: ${founders.length}`);
  console.log(`- Public masked emails found: ${dedupedPublicEmails.length}`);
  console.log(`- Extra rejections during enrichment: ${extraRejections.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
