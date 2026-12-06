/**
 * Client/server-agnostic CV heuristic parser and Spikes scorer.
 * PDF extraction happens strictly in the browser via pdfjs-dist; only confirmed facts are stored.
 */

const INDIAN_COLLEGES = [
  'IIT Bombay', 'IIT Delhi', 'IIT Madras', 'IIT Kanpur', 'IIT Kharagpur', 'IIT Roorkee',
  'IIT Guwahati', 'IIT BHU', 'IIT Hyderabad', 'IIT Indore', 'IIT Dhanbad', 'IIT Mandi',
  'BITS Pilani', 'BITS Goa', 'BITS Hyderabad',
  'IIIT Hyderabad', 'IIIT Delhi', 'IIIT Bangalore', 'IIIT Allahabad',
  'NIT Trichy', 'NIT Surathkal', 'NIT Warangal', 'NIT Rourkela', 'NIT Calicut', 'MNIT Jaipur',
  'IIM Ahmedabad', 'IIM Bangalore', 'IIM Calcutta', 'ISB Hyderabad',
  'SRCC', 'DTU', 'NSUT', 'NSIT', 'MAIT', 'MSIT', 'IGDTUW', 'VJTI', 'COEP', 'RVCE',
  'Manipal', 'VIT', 'SRM', 'Jadavpur University', 'Delhi University', 'Anna University',
  'Stanford', 'MIT', 'CMU', 'Berkeley', 'Harvard',
];

const KNOWN_COMPANIES = [
  'Google', 'Microsoft', 'Amazon', 'AWS', 'Meta', 'Apple', 'Atlassian', 'Stripe', 'Uber',
  'Flipkart', 'Razorpay', 'Zerodha', 'Postman', 'BrowserStack', 'Zomato', 'Swiggy',
  'PhonePe', 'Paytm', 'CRED', 'Groww', 'Meesho', 'Cashfree', 'Juspay', 'Hasura', 'Freshworks',
  'Zoho', 'Goldman Sachs', 'Morgan Stanley', 'JPMorgan', 'American Express', 'DE Shaw',
  'Quadeye', 'Tower Research', 'McKinsey', 'BCG', 'Bain', 'ShareChat', 'Dream11', 'Adobe',
  'Nvidia', 'Qualcomm', 'Samsung', 'Oracle', 'Salesforce', 'Intuit',
];

const SKILLS_TAXONOMY = [
  'Python', 'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Go', 'Rust',
  'Java', 'C++', 'Kotlin', 'PostgreSQL', 'SQL', 'Redis', 'Kafka', 'Docker', 'Kubernetes',
  'AWS', 'GCP', 'PyTorch', 'TensorFlow', 'LLM', 'FastAPI', 'GraphQL', 'Tailwind', 'Solidity',
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findSnippet(lines, pattern) {
  const line = lines.find((l) => pattern.test(l));
  return line ? line.trim().slice(0, 140) : '';
}

/**
 * Parse extracted CV text into structured "What we read" items with source snippets,
 * plus top 5 proposed Spikes.
 * @param {string} rawText
 */
export function parseCvText(rawText = '') {
  const text = String(rawText || '').replace(/\r\n/g, '\n');
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const detected = [];

  // Name guess: first short non-header line
  const firstLine = lines.find((l) => l.length >= 3 && l.length <= 50 && !/@|http|resume|curriculum/i.test(l));
  if (firstLine) {
    detected.push({ field: 'name', value: firstLine, snippet: firstLine });
  }

  // College
  const colleges = [];
  for (const col of INDIAN_COLLEGES) {
    const re = new RegExp(`\\b${escapeRe(col)}\\b`, 'i');
    if (re.test(text)) {
      colleges.push(col);
      detected.push({ field: 'education', value: col, snippet: findSnippet(lines, re) });
    }
  }

  // Past companies
  const companies = [];
  for (const comp of KNOWN_COMPANIES) {
    const re = new RegExp(`\\b${escapeRe(comp)}\\b`, 'i');
    if (re.test(text)) {
      companies.push(comp);
      detected.push({ field: 'pastCompany', value: comp, snippet: findSnippet(lines, re) });
    }
  }

  // Skills
  const skills = [];
  for (const sk of SKILLS_TAXONOMY) {
    const re = new RegExp(`\\b${escapeRe(sk)}\\b`, 'i');
    if (re.test(text)) {
      skills.push(sk);
    }
  }
  if (skills.length > 0) {
    detected.push({
      field: 'skills',
      value: skills.join(', '),
      snippet: findSnippet(lines, new RegExp(`\\b${escapeRe(skills[0])}\\b`, 'i')),
    });
  }

  // Links (GitHub / portfolio, never storing raw phone/address)
  const ghMatch = text.match(/https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  if (ghMatch) {
    detected.push({ field: 'github', value: ghMatch[0], snippet: ghMatch[0] });
  }

  // Score candidate bullet lines for Top 5 Spikes
  const candidateLines = lines.filter((l) => {
    const words = l.split(/\s+/).length;
    return words >= 6 && words <= 32 && !/@|^\+?\d{8,}|linkedin\.com/i.test(l);
  });

  const scoredSpikes = candidateLines
    .map((line) => {
      let score = 0;
      const tags = [];
      if (/\d+%|\d+x|\b\d{2,}\+?\s*(users|ms|req|rps|requests|students|downloads|stars|customers)\b/i.test(line)) {
        score += 3;
        tags.push('metrics');
      }
      if (/\b(built|architected|led|shipped|launched|founded|designed|scaled|reduced|improved|created)\b/i.test(line)) {
        score += 2;
        tags.push('ownership');
      }
      if (KNOWN_COMPANIES.some((c) => new RegExp(`\\b${escapeRe(c)}\\b`, 'i').test(line))) {
        score += 2;
        tags.push('brand');
      }
      if (/\b(2024|2025|2026)\b/.test(line)) {
        score += 1.5;
        tags.push('recency');
      }
      return {
        text: line.replace(/^[•\-*]\s*/, ''),
        score,
        tags,
        pinned: true,
      };
    })
    .filter((s) => s.score >= 2)
    .sort((a, b) => b.score - a.score);

  const uniqueSpikes = [];
  const seen = new Set();
  for (const sp of scoredSpikes) {
    if (!seen.has(sp.text)) {
      seen.add(sp.text);
      uniqueSpikes.push(sp);
    }
    if (uniqueSpikes.length >= 5) break;
  }

  return {
    name: firstLine || '',
    education: colleges,
    pastCompanies: companies,
    skills,
    githubUrl: ghMatch ? ghMatch[0] : '',
    whatWeRead: detected,
    spikes: uniqueSpikes,
  };
}

export const DEMO_PERSONA = {
  name: 'Aarav Mehta',
  college: 'NSUT Delhi',
  graduationYear: '2026',
  pastCompanies: ['Razorpay', 'Postman'],
  skills: ['TypeScript', 'Next.js', 'Python', 'PostgreSQL', 'LLM', 'FastAPI'],
  targetSectors: ['AI', 'Devtools', 'Fintech'],
  targetCities: ['Bengaluru', 'Delhi-NCR'],
  targetStages: ['Seed', 'Series A'],
  whySmallStartups: 'High ownership shipping core product features directly with founders.',
  whatBuiltProudOf: 'Built an open-source SQL query latency profiler used by 400+ developers.',
  lookingForRole: 'Software Engineering Intern / New Grad (AI & Backend)',
  githubUrl: 'https://github.com/aarav-mehta-dev',
  portfolioUrl: 'https://aaravmehta.dev',
  defaultTone: 'crisp',
  signature: 'Best,\nAarav Mehta\nB.Tech CS, NSUT Delhi (2026)',
  followupCadence: [3, 7, 14],
  spikes: [
    {
      text: 'Interned at Razorpay (Payments Infra): reduced webhook retry p95 latency by 34% in Go & PostgreSQL (2025).',
      tags: ['metrics', 'ownership', 'brand', 'recency'],
      pinned: true,
    },
    {
      text: 'Built QueryLens, an open-source Postgres EXPLAIN analyzer with 420+ GitHub stars (2025).',
      tags: ['metrics', 'ownership', 'recency'],
      pinned: true,
    },
    {
      text: 'Postman Student Expert: shipped an automated OpenAPI diff runner in TypeScript for 18 student teams (2024).',
      tags: ['ownership', 'brand', 'recency'],
      pinned: true,
    },
    {
      text: 'Built a real-time voice-to-SQL assistant using FastAPI and streaming WebSockets (<350ms TTFT).',
      tags: ['metrics', 'ownership'],
      pinned: false,
    },
    {
      text: 'Winner, Smart India Hackathon 2024 (Fintech Track) out of 300+ finalist teams.',
      tags: ['metrics', 'brand'],
      pinned: false,
    },
  ],
};
