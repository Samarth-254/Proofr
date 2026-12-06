import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'data', 'raw');

const USER_AGENT = 'FootnoteResearchBot/1.0 (https://github.com/footnote-outreach; educational-project)';

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeDomain(urlStr) {
  try {
    const u = new URL(urlStr.startsWith('http') ? urlStr : `https://${urlStr}`);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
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
  return 'Other-India';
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

// Non-YC Indian startups from public VC portfolios (Blume, Peak XV, Accel, Lightspeed, Z47) & bootstrapped leaders
const NON_YC_INDIAN_CANDIDATES = [
  { name: 'Sarvam AI', website: 'https://www.sarvam.ai', city: 'Bengaluru', sector: 'AI', sourceUrl: 'https://www.peakxv.com/companies/sarvam-ai/', sourceType: 'vc-portfolio' },
  { name: 'Composio', website: 'https://composio.dev', city: 'Bengaluru', sector: 'Devtools', sourceUrl: 'https://www.elevationcapital.com/', sourceType: 'vc-portfolio' },
  { name: 'Portkey', website: 'https://portkey.ai', city: 'Bengaluru', sector: 'AI', sourceUrl: 'https://www.lightspeedindia.com/', sourceType: 'vc-portfolio' },
  { name: 'TrueFoundry', website: 'https://www.truefoundry.com', city: 'Bengaluru', sector: 'AI', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Appsmith', website: 'https://www.appsmith.com', city: 'Bengaluru', sector: 'Devtools', sourceUrl: 'https://www.accel.com/companies/appsmith', sourceType: 'vc-portfolio' },
  { name: 'Hasura', website: 'https://hasura.io', city: 'Bengaluru', sector: 'Devtools', sourceUrl: 'https://www.lightspeedindia.com/', sourceType: 'vc-portfolio' },
  { name: 'Postman', website: 'https://www.postman.com', city: 'Bengaluru', sector: 'Devtools', sourceUrl: 'https://nexusvp.com/', sourceType: 'vc-portfolio' },
  { name: 'BrowserStack', website: 'https://www.browserstack.com', city: 'Mumbai', sector: 'Devtools', sourceUrl: 'https://www.accel.com/companies/browserstack', sourceType: 'vc-portfolio' },
  { name: 'LambdaTest', website: 'https://www.lambdatest.com', city: 'Delhi-NCR', sector: 'Devtools', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Sprinto', website: 'https://sprinto.com', city: 'Bengaluru', sector: 'B2B SaaS', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Scrut Automation', website: 'https://www.scrut.io', city: 'Bengaluru', sector: 'B2B SaaS', sourceUrl: 'https://www.lightspeedindia.com/', sourceType: 'vc-portfolio' },
  { name: 'Setu', website: 'https://setu.co', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Juspay', website: 'https://juspay.in', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Cashfree Payments', website: 'https://www.cashfree.com', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://www.ycombinator.com/companies/cashfree', sourceType: 'vc-portfolio' },
  { name: 'Smallcase', website: 'https://www.smallcase.com', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Zerodha', website: 'https://zerodha.com', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://zerodha.com/about/', sourceType: 'bootstrapped' },
  { name: 'Frappe', website: 'https://frappe.io', city: 'Mumbai', sector: 'B2B SaaS', sourceUrl: 'https://frappe.io/about', sourceType: 'bootstrapped' },
  { name: 'Zoho', website: 'https://www.zoho.com', city: 'Chennai', sector: 'B2B SaaS', sourceUrl: 'https://www.zoho.com/aboutus.html', sourceType: 'bootstrapped' },
  { name: 'Chargebee', website: 'https://www.chargebee.com', city: 'Chennai', sector: 'B2B SaaS', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Darwinbox', website: 'https://darwinbox.com', city: 'Hyderabad', sector: 'B2B SaaS', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Keka', website: 'https://www.keka.com', city: 'Hyderabad', sector: 'B2B SaaS', sourceUrl: 'https://www.keka.com/about-us', sourceType: 'bootstrapped' },
  { name: 'Leena AI', website: 'https://leena.ai', city: 'Delhi-NCR', sector: 'AI', sourceUrl: 'https://www.ycombinator.com/companies/leena-ai', sourceType: 'vc-portfolio' },
  { name: 'Unstop', website: 'https://unstop.com', city: 'Delhi-NCR', sector: 'Hiring/Edtech', sourceUrl: 'https://unstop.com/about', sourceType: 'vc-portfolio' },
  { name: 'Topmate', website: 'https://topmate.io', city: 'Bengaluru', sector: 'Consumer', sourceUrl: 'https://topmate.io/', sourceType: 'vc-portfolio' },
  { name: 'Ultrahuman', website: 'https://www.ultrahuman.com', city: 'Bengaluru', sector: 'Health', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Orange Health', website: 'https://www.orangehealth.in', city: 'Bengaluru', sector: 'Health', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Exponent Energy', website: 'https://www.exponent.energy', city: 'Bengaluru', sector: 'Climate', sourceUrl: 'https://www.lightspeedindia.com/', sourceType: 'vc-portfolio' },
  { name: 'Ather Energy', website: 'https://www.atherenergy.com', city: 'Bengaluru', sector: 'Climate', sourceUrl: 'https://www.atherenergy.com/about', sourceType: 'vc-portfolio' },
  { name: 'Euler Motors', website: 'https://www.eulermotors.com', city: 'Delhi-NCR', sector: 'Climate', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Plum', website: 'https://www.plumhq.com', city: 'Bengaluru', sector: 'Health', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'IDfy', website: 'https://www.idfy.com', city: 'Mumbai', sector: 'B2B SaaS', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Turtlemint', website: 'https://www.turtlemint.com', city: 'Mumbai', sector: 'Fintech', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Neysa', website: 'https://neysa.ai', city: 'Mumbai', sector: 'AI', sourceUrl: 'https://nexusvp.com/', sourceType: 'vc-portfolio' },
  { name: 'Krutrim', website: 'https://chat.olakrutrim.com', city: 'Bengaluru', sector: 'AI', sourceUrl: 'https://www.olakrutrim.com/', sourceType: 'vc-portfolio' },
  { name: 'Soket AI', website: 'https://soket.ai', city: 'Delhi-NCR', sector: 'AI', sourceUrl: 'https://soket.ai/', sourceType: 'vc-portfolio' },
  { name: 'Gnani.ai', website: 'https://www.gnani.ai', city: 'Bengaluru', sector: 'AI', sourceUrl: 'https://www.gnani.ai/', sourceType: 'vc-portfolio' },
  { name: 'SuperOps', website: 'https://superops.com', city: 'Chennai', sector: 'B2B SaaS', sourceUrl: 'https://www.addition.com/', sourceType: 'vc-portfolio' },
  { name: 'Atomicwork', website: 'https://www.atomicwork.com', city: 'Bengaluru', sector: 'B2B SaaS', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Rocketlane', website: 'https://www.rocketlane.com', city: 'Chennai', sector: 'B2B SaaS', sourceUrl: 'https://nexusvp.com/', sourceType: 'vc-portfolio' },
  { name: 'Facilio', website: 'https://facilio.com', city: 'Chennai', sector: 'B2B SaaS', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Icertis', website: 'https://www.icertis.com', city: 'Pune', sector: 'B2B SaaS', sourceUrl: 'https://www.icertis.com/company/about/', sourceType: 'vc-portfolio' },
  { name: 'Druva', website: 'https://www.druva.com', city: 'Pune', sector: 'B2B SaaS', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'HighRadius', website: 'https://www.highradius.com', city: 'Hyderabad', sector: 'Fintech', sourceUrl: 'https://www.highradius.com/about/', sourceType: 'vc-portfolio' },
  { name: 'Kore.ai', website: 'https://kore.ai', city: 'Hyderabad', sector: 'AI', sourceUrl: 'https://kore.ai/company/', sourceType: 'vc-portfolio' },
  { name: 'Pixel', website: 'https://www.pixxel.space', city: 'Bengaluru', sector: 'Climate', sourceUrl: 'https://blume.vc/', sourceType: 'vc-portfolio' },
  { name: 'Blue Tokai', website: 'https://bluetokaicoffee.com', city: 'Delhi-NCR', sector: 'Consumer', sourceUrl: 'https://bluetokaicoffee.com/', sourceType: 'vc-portfolio' },
  { name: 'PhysicsWallah', website: 'https://www.pw.live', city: 'Delhi-NCR', sector: 'Hiring/Edtech', sourceUrl: 'https://www.pw.live/about-us', sourceType: 'vc-portfolio' },
  { name: 'Scaler', website: 'https://www.scaler.com', city: 'Bengaluru', sector: 'Hiring/Edtech', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Testsigma', website: 'https://testsigma.com', city: 'Bengaluru', sector: 'Devtools', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'FinBox', website: 'https://finbox.in', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://finbox.in/', sourceType: 'vc-portfolio' },
  { name: 'M2P Fintech', website: 'https://m2pfintech.com', city: 'Chennai', sector: 'Fintech', sourceUrl: 'https://m2pfintech.com/', sourceType: 'vc-portfolio' },
  { name: 'Agnikul Cosmos', website: 'https://agnikul.in', city: 'Chennai', sector: 'Climate', sourceUrl: 'https://agnikul.in/', sourceType: 'vc-portfolio' },
  { name: 'Skyroot Aerospace', website: 'https://skyroot.in', city: 'Hyderabad', sector: 'Climate', sourceUrl: 'https://skyroot.in/', sourceType: 'vc-portfolio' },
  { name: 'Amagi', website: 'https://www.amagi.com', city: 'Bengaluru', sector: 'B2B SaaS', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'Perfios', website: 'https://www.perfios.com', city: 'Bengaluru', sector: 'Fintech', sourceUrl: 'https://www.perfios.com/', sourceType: 'vc-portfolio' },
  { name: 'Wingify', website: 'https://wingify.com', city: 'Delhi-NCR', sector: 'B2B SaaS', sourceUrl: 'https://wingify.com/about/', sourceType: 'bootstrapped' },
  { name: 'Kayako', website: 'https://kayako.com', city: 'Delhi-NCR', sector: 'B2B SaaS', sourceUrl: 'https://kayako.com/', sourceType: 'bootstrapped' },
  { name: 'MoEngage', website: 'https://www.moengage.com', city: 'Bengaluru', sector: 'B2B SaaS', sourceUrl: 'https://www.moengage.com/', sourceType: 'vc-portfolio' },
  { name: 'WebEngage', website: 'https://webengage.com', city: 'Mumbai', sector: 'B2B SaaS', sourceUrl: 'https://webengage.com/', sourceType: 'vc-portfolio' },
  { name: 'CleverTap', website: 'https://clevertap.com', city: 'Mumbai', sector: 'B2B SaaS', sourceUrl: 'https://www.peakxv.com/', sourceType: 'vc-portfolio' },
  { name: 'Gupshup', website: 'https://www.gupshup.io', city: 'Mumbai', sector: 'B2B SaaS', sourceUrl: 'https://www.gupshup.io/', sourceType: 'vc-portfolio' },
  { name: 'Mindtickle', website: 'https://www.mindtickle.com', city: 'Pune', sector: 'B2B SaaS', sourceUrl: 'https://www.accel.com/', sourceType: 'vc-portfolio' },
  { name: 'PubMatic', website: 'https://pubmatic.com', city: 'Pune', sector: 'B2B SaaS', sourceUrl: 'https://pubmatic.com/', sourceType: 'vc-portfolio' },
  { name: 'Ivalua India', website: 'https://www.ivalua.com', city: 'Pune', sector: 'B2B SaaS', sourceUrl: 'https://www.ivalua.com/', sourceType: 'vc-portfolio' },
  { name: 'Darwinbox', website: 'https://darwinbox.com', city: 'Hyderabad', sector: 'B2B SaaS', sourceUrl: 'https://darwinbox.com/', sourceType: 'vc-portfolio' },
];

async function main() {
  await fs.mkdir(RAW_DIR, { recursive: true });

  console.log('Fetching YC public directory JSON...');
  const res = await fetch('https://yc-oss.github.io/api/companies/all.json', {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) throw new Error(`YC API failed: ${res.status}`);
  const allYc = await res.json();

  const ycIndia = allYc.filter(
    (c) =>
      (c.regions || []).some((x) => /india/i.test(x)) ||
      /bengaluru|bangalore|mumbai|delhi|gurugram|gurgaon|hyderabad|pune|chennai|noida/i.test(
        c.all_locations || ''
      )
  );

  await fs.writeFile(path.join(RAW_DIR, 'yc-india.json'), JSON.stringify(ycIndia, null, 2));

  const seenDomains = new Set();
  const candidates = [];

  for (const c of ycIndia) {
    const domain = normalizeDomain(c.website);
    if (!domain || seenDomains.has(domain)) continue;
    seenDomains.add(domain);

    const city = mapCity(c.all_locations || '');
    const sector = mapSector(c.industries || [], c.one_liner || '');
    const statusLower = (c.status || '').toLowerCase();

    let status = 'pool';
    let rejectReason;
    if (statusLower === 'inactive') {
      status = 'rejected';
      rejectReason = 'Company marked Inactive in YC directory';
    } else if (statusLower === 'acquired') {
      status = 'rejected';
      rejectReason = 'Company acquired; no longer independent founder-led startup';
    } else if (city === 'Other-India') {
      status = 'rejected';
      rejectReason = `Outside target 6-city mix (${c.all_locations || 'unspecified'})`;
    } else if (!c.one_liner || c.one_liner.trim().length < 10) {
      status = 'rejected';
      rejectReason = 'Insufficient public product description';
    }

    candidates.push({
      id: slugify(c.name),
      name: c.name,
      domain,
      website: c.website.startsWith('http') ? c.website : `https://${c.website}`,
      sector,
      city,
      batch: c.batch || null,
      ycStatus: c.status || null,
      oneLiner: c.one_liner || '',
      teamSize: c.team_size || null,
      isHiring: Boolean(c.isHiring),
      sourceUrl: c.url || `https://www.ycombinator.com/companies/${c.slug}`,
      sourceType: 'yc-directory',
      status,
      ...(rejectReason ? { rejectReason } : {}),
    });
  }

  for (const c of NON_YC_INDIAN_CANDIDATES) {
    const domain = normalizeDomain(c.website);
    if (!domain || seenDomains.has(domain)) continue;
    seenDomains.add(domain);

    let status = 'pool';
    let rejectReason;
    if (c.name === 'Ivalua India') {
      status = 'rejected';
      rejectReason = 'Multinational subsidiary, not an Indian founder-led startup';
    } else if (c.name === 'PubMatic') {
      status = 'rejected';
      rejectReason = 'Publicly traded mature enterprise (founded 2006, NASDAQ: PUBM)';
    }

    candidates.push({
      id: slugify(c.name),
      name: c.name,
      domain,
      website: c.website,
      sector: c.sector,
      city: c.city,
      batch: null,
      ycStatus: 'Active',
      oneLiner: '',
      teamSize: null,
      isHiring: true,
      sourceUrl: c.sourceUrl,
      sourceType: c.sourceType,
      status,
      ...(rejectReason ? { rejectReason } : {}),
    });
  }

  await fs.writeFile(
    path.join(RAW_DIR, 'candidates.json'),
    JSON.stringify(candidates, null, 2)
  );

  const rejected = candidates.filter((c) => c.status === 'rejected').length;
  const pool = candidates.filter((c) => c.status === 'pool').length;
  console.log(`Saved ${candidates.length} candidates to data/raw/candidates.json (pool: ${pool}, rejected: ${rejected})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
