/**
 * Deterministic bio parser for Phase A.5:
 * - Extracts institution names into education[]
 * - Extracts ALL listed past companies/firms into pastCompanies[]
 * - Extracts prior exits into priorExits[]
 * - Produces short paraphrased bioFacts[] (<= 20 words, third-person, no filler)
 */

export function decodeHtml(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

const KNOWN_SCHOOLS = [
  'IIT Bombay', 'IIT Delhi', 'IIT Madras', 'IIT Kanpur', 'IIT Kharagpur', 'IIT Roorkee',
  'IIT Guwahati', 'IIT BHU', 'IIT Hyderabad', 'IIT Indore', 'IIT Dhanbad', 'IIT Mandi',
  'IIT Ropar', 'IIT Patna', 'IIT Jodhpur', 'IIT Tirupati', 'IIT Palakkad',
  'BITS Pilani', 'BITS Goa', 'BITS Hyderabad',
  'IIIT Hyderabad', 'IIIT Delhi', 'IIIT Bangalore', 'IIIT Allahabad',
  'NIT Trichy', 'NIT Surathkal', 'NIT Warangal', 'NIT Rourkela', 'NIT Calicut', 'NIT Allahabad', 'MNIT Jaipur',
  'IIM Ahmedabad', 'IIM Bangalore', 'IIM Calcutta', 'IIM Lucknow', 'IIM Indore', 'IIM Kozhikode',
  'ISB Hyderabad', 'ISB', 'SRCC', 'DTU', 'NSUT', 'NSIT', 'DCE', 'VJTI', 'COEP', 'RVCE', 'BMSCE',
  'Manipal Institute of Technology', 'VIT', 'SRM', 'Anna University', 'Jadavpur University', 'Delhi University',
  'Stanford University', 'Stanford', 'MIT', 'UC Berkeley', 'Berkeley', 'Harvard', 'Carnegie Mellon', 'CMU',
  'Columbia University', 'Cornell', 'University of Michigan', 'Georgia Tech', 'UIUC', 'UCLA', 'UT Austin',
  'Oxford', 'Cambridge', 'ETH Zurich', 'NUS', 'NTU', 'Wharton', 'INSEAD', 'LBS',
];

const KNOWN_COMPANIES = [
  'Google', 'Microsoft', 'Amazon', 'AWS', 'Meta', 'Facebook', 'Apple', 'Netflix', 'Stripe', 'Uber',
  'Airbnb', 'LinkedIn', 'Twitter', 'X', 'Atlassian', 'Salesforce', 'Oracle', 'Adobe', 'Nvidia',
  'Qualcomm', 'Intel', 'Cisco', 'IBM', 'SAP', 'VMware', 'Palantir', 'Databricks', 'Snowflake',
  'Goldman Sachs', 'Morgan Stanley', 'JPMorgan', 'JP Morgan', 'American Express', 'Amex', 'Citi', 'Barclays',
  'McKinsey', 'BCG', 'Boston Consulting Group', 'Bain', 'Deloitte', 'KPMG', 'EY', 'PwC', 'Accenture',
  'Quadeye', 'Tower Research', 'DE Shaw', 'Jane Street', 'Citadel', 'Two Sigma', 'WorldQuant',
  'Flipkart', 'Razorpay', 'Zomato', 'Swiggy', 'PhonePe', 'Paytm', 'CRED', 'Groww', 'Zerodha',
  'Meesho', 'Ola', 'Urban Company', 'Nykaa', 'Myntra', 'Snapdeal', 'InMobi', 'Mu Sigma',
  'Freshworks', 'Zoho', 'Postman', 'BrowserStack', 'Chargebee', 'Hasura', 'Druva', 'Icertis',
  'Tata 1mg', '1mg', 'ShareChat', 'Dream11', 'Udaan', 'Delhivery', 'Lenskart', 'Cars24', 'Spinny',
  'Khatabook', 'OkCredit', 'Velocity', 'Pine Labs', 'Juspay', 'Cashfree', 'BharatPe', 'Slice',
  'Nexus Venture Partners', 'Peak XV', 'Sequoia', 'Accel', 'Blume Ventures', 'Lightspeed', 'Elevation Capital',
  'Airtel', 'Jio', 'Reliance', 'Infosys', 'Wipro', 'TCS', 'HCL', 'Samsung', 'Sony', 'Yahoo', 'PayPal',
  'Intuit', 'ServiceNow', 'Twilio', 'Cloudflare', 'Figma', 'Notion', 'Shopify', 'Coinbase', 'Robinhood',
];

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanEntityList(rawChunk) {
  return rawChunk
    .split(/,|&|\band\b|\//i)
    .map((s) => s.replace(/\(.*?\)/g, '').trim())
    .map((s) => s.replace(/^(at|with|in|the|a|an)\s+/i, '').trim())
    .filter((s) => s.length >= 2 && s.length <= 45 && /^[A-Z0-9]/.test(s))
    .filter((s) => !/^(India|USA|US|UK|Years|Months|Software|Product|Engineering|Senior|Lead|Manager)$/i.test(s));
}

/**
 * Parse a founder bio into structured education, pastCompanies, priorExits, and short paraphrased bioFacts.
 * @param {string} rawBio
 * @param {string} sourceUrl
 * @param {string} [founderName]
 */
export function parseStructuredFounderBio(rawBio = '', sourceUrl, founderName = '') {
  const bio = decodeHtml(rawBio).replace(/\s+/g, ' ').trim();
  const education = [];
  const pastCompanies = [];
  const priorExits = [];
  const bioFacts = [];

  if (!bio) {
    return { education, pastCompanies, priorExits, bioFacts };
  }

  // 1. Education extraction (institution names only)
  const seenEdu = new Set();
  for (const school of KNOWN_SCHOOLS) {
    const re = new RegExp(`\\b${escapeRegExp(school)}\\b`, 'i');
    if (re.test(bio) && !seenEdu.has(school.toLowerCase())) {
      // Avoid matching generic "NIT" inside another word, already bounded by \b
      seenEdu.add(school.toLowerCase());
      education.push({ text: school, sourceUrl, confidence: 'high' });
    }
  }
  // Fallback generic IIT/NIT/IIM/IIIT + City if not in KNOWN_SCHOOLS
  const genericIndianInst = bio.match(/\b(IIT|IIM|NIT|IIIT)\s+([A-Z][a-zA-Z]+)\b/g) || [];
  for (const inst of genericIndianInst) {
    if (!seenEdu.has(inst.toLowerCase())) {
      seenEdu.add(inst.toLowerCase());
      education.push({ text: inst, sourceUrl, confidence: 'high' });
    }
  }

  // 2. Past companies extraction (known companies + clause extraction)
  const seenComp = new Set();
  const addCompany = (name, confidence = 'high') => {
    const norm = name.trim();
    const key = norm.toLowerCase();
    if (!norm || norm.length < 2 || seenComp.has(key)) return;
    // Skip if it's the school name
    if (seenEdu.has(key)) return;
    seenComp.add(key);
    pastCompanies.push({ text: norm, sourceUrl, confidence });
  };

  for (const comp of KNOWN_COMPANIES) {
    const re = comp === 'X'
      ? /\bex-X\b|\bat X\b/i
      : new RegExp(`\\b${escapeRegExp(comp)}\\b`, 'i');
    if (re.test(bio)) {
      addCompany(comp, 'high');
    }
  }

  // Clause-based extraction for "worked at A, B and C", "experiences at A, B, and C", "ex-Company"
  const clauseRegexes = [
    /(?:work(?:ed)?\s+experiences?\s+at|previously\s+(?:worked\s+)?at|earlier\s+worked\s+(?:in|at)|prior\s+to\s+joining\s+[^,]+,?\s+[^.]*?\bat|former\s+[^.]*?\bat)\s+([^.;]+)/gi,
    /\bex-([A-Z][A-Za-z0-9&.-]{1,30})/g,
  ];
  for (const re of clauseRegexes) {
    let m;
    while ((m = re.exec(bio)) !== null) {
      const candidates = cleanEntityList(m[1]);
      for (const c of candidates) {
        addCompany(c, 'medium');
      }
    }
  }

  // 3. Prior exits / previously founded
  const exitMatch = bio.match(/(?:previously\s+(?:founded|co-founded)|prior\s+exit|exited\s+to)\s+([^.;]+)/i);
  if (exitMatch) {
    const exitText = exitMatch[0].trim().split(/\s+/).slice(0, 12).join(' ');
    priorExits.push({ text: exitText, sourceUrl, confidence: 'high' });
  }

  // 4. Short paraphrased bioFact (max ~20 words, third-person, no filler)
  const isContentFree = /^(founder|co-founder|ceo|cto)\s+(at|of)\s+/i.test(bio) && bio.split(/\s+/).length <= 7;
  if (!isContentFree && bio.length >= 20) {
    // Strip first-person fluff and summarize cleanly to <= 20 words
    let firstSentence = bio.split(/(?<=[.!?])\s+/)[0] || bio;
    firstSentence = firstSentence
      .replace(/\b(I am|I'm|I have|I've|We are|We're)\b/gi, founderName ? `${founderName.split(' ')[0]} is` : 'Founder is')
      .replace(/\b(my|our)\b/gi, 'their')
      .replace(/\s+/g, ' ')
      .trim();
    const words = firstSentence.split(/\s+/);
    const shortFact = words.length > 20 ? `${words.slice(0, 19).join(' ')}…` : firstSentence;
    if (shortFact.split(/\s+/).length >= 5) {
      bioFacts.push({ text: shortFact, sourceUrl, confidence: 'high' });
    }
  }

  return { education, pastCompanies, priorExits, bioFacts };
}
