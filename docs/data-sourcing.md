# Data Sourcing & Curation Methodology

## 1. Permitted Public Sources Used
All data in Footnote was collected exclusively from unauthenticated, public, non-paywalled sources:
1. **Y Combinator Public Company Directory** (`https://yc-oss.github.io/api/companies/all.json` and individual public company pages at `https://www.ycombinator.com/companies/<slug>`):
   - Used for startup name, official domain/website, one-line product summary, batch, reported team size, hiring flag, public founder names/titles/bios/X handles, and public YC launches/news items.
2. **Public Venture Capital Portfolio Pages & Bootstrapped Company Pages** (Blume Ventures, Peak XV Partners, Accel India, Lightspeed India, Elevation Capital, Nexus VP, and official `/about` pages):
   - Used to expand the 250+ candidate pool in `/data/raw/candidates.json` beyond YC.
3. **Public Applicant Tracking System (ATS) Job-Board APIs**:
   - Greenhouse Boards API (`https://boards-api.greenhouse.io/v1/boards/<slug>/jobs`)
   - Lever Postings API (`https://api.lever.co/v0/postings/<slug>?mode=json`)
   - Ashby Job-Board API (`https://api.ashbyhq.com/posting-api/job-board/<slug>`)
   - Used to verify live engineering hiring, role URLs, and intern/fresher-friendly openings.
4. **Official Company Websites**:
   - Used to verify domain liveness, extract technology/stack signals, and identify publicly listed contact/team email patterns (stored strictly in masked form in `/data/public-emails.json`).

## 2. Method & Ethics
- **Rate limiting & caching**: Every HTTP response is cached in `/data/raw/pages/` so repeated runs do not re-hit origin servers. Polite `User-Agent` (`FootnoteResearchBot/1.0`) and short timeouts (3–8s) are enforced.
- **No LinkedIn scraping**: Zero LinkedIn pages or authenticated APIs were accessed.
- **No PII**: No personal phone numbers, home addresses, or family details are stored.
- **No raw founder emails in Git**: Raw email patterns and probe outputs go strictly to `/private/` (gitignored). Public files (`/data/public-emails.json`, `/data/email-benchmark.json`) contain masked emails (`p***@domain.com`) only.
- **100% Sourced Facts**: Every stored fact (`{ text, sourceUrl, confidence }`) carries an explicit `sourceUrl`. Unsourced claims are dropped.

## 3. Exclusions, Rejections & Phase A.5 Curation (80/158 -> 60/110)
The initial Phase A pass enriched 80 startups and 158 founders. During Phase A.5 quality curation, we tightened the bar to eliminate sparse profiles and undated hooks:
- Required `>= 50%` of a startup's founders to have structured `education` or `pastCompanies` extracted from public bios.
- Dropped undated hooks and hooks older than 18 months (`publishedAt < 2025-06-06`).
- Curated down to the top **60 startups / 110 founders** (achieving **77.3%** founders with structured education/past-company facts and **55.0%** startups with a dated 18-month hook). The 20 excluded startups and all earlier directory exclusions are logged in `/data/raw/candidates.json`.

Candidates in `/data/raw/candidates.json` were rejected for any of the following reasons:
- Marked `Inactive` or `Acquired` in public directories.
- Located outside the target 6 Indian startup hubs (Bengaluru, Delhi-NCR, Mumbai, Hyderabad, Pune, Chennai).
- Multinational subsidiaries or mature publicly traded enterprises.
- Unreachable official website or missing public founder profiles.
- Insufficient public product description.

## 4. Known Gaps
- **Private/early-stage funding amounts**: Exact funding amounts and valuations are omitted unless publicly announced on the linked source URL.
- **Education & past-company completeness**: Some founders have minimal public bios on YC/company pages; rather than scraping LinkedIn or guessing, those arrays are left empty (`[]`) and marked as unverified/omitted.
- **Non-YC bootstrapped & VC-backed startups**: Included in `/data/raw/candidates.json` for discovery breadth; the enriched v1 dataset prioritizes startups with structured public founder + launch + hiring pages.
