# Selection Rules — Footnote Indian Startup Dataset

**Target Audience**: Final-year engineering student (CS / IT / ECE / related) seeking a software engineering, AI/ML, product engineering, or founder's-office internship or entry-level role at a high-ownership Indian startup.

---

## 1. Geographic & Stage Scope
- **Geography**: India-based startups (HQ or primary engineering team in India). Target city mix:
  - Bengaluru
  - Delhi-NCR (Gurugram, Noida, New Delhi)
  - Mumbai
  - Hyderabad
  - Pune
  - Chennai
- **Stage**: Seed to Growth stage (Seed, Series A, Series B, Series C+), plus strong bootstrapped / profitable product companies.
- **Leadership**: Founder-led (at least one active co-founder on the executive/engineering team).

## 2. Sector Coverage
Sectors prioritized for engineering students:
1. **AI** (applied AI, voice/agentic AI, ML infra, developer AI)
2. **Devtools** (API infra, observability, testing, cloud/DB tooling)
3. **Fintech** (payments, lending infra, wealth/brokerage tech, compliance)
4. **B2B SaaS** (workflow automation, vertical SaaS, enterprise software)
5. **Consumer** (D2C tech, commerce infra, consumer apps with strong eng)
6. **Health** (digital health, diagnostics tech, healthtech platforms)
7. **Climate** (EV, battery/grid tech, carbon/sustainability software)
8. **Hiring / Edtech** (talent tech, developer hiring, upskilling platforms)

## 3. Inclusion Criteria (Must Meet All)
1. **Active Indian presence**: Verifiable India office/engineering presence on official website, careers page, or public company registry/directory.
2. **Recent signal of momentum**: Evidence of recent funding (2023–2026) OR active public hiring (live careers page, Greenhouse/Lever/Ashby board, or engineering job postings) OR active product launches (2024–2026).
3. **Verifiable official domain**: Working HTTPS website with an identifiable company domain.
4. **Identifiable founder(s)**: At least 1–2 founders whose names, roles, and at least one verifiable background fact or public hook (talk, blog post, launch, podcast, funding quote) can be sourced from permitted public URLs.
5. **100% Sourced Facts**: Every stored fact (`{ text, sourceUrl, confidence }`) must link directly to a permitted public URL. Unsourced claims are dropped.

## 4. Exclusion Criteria (Reject & Log)
- **No LinkedIn scraping**: Any candidate where data would require logging into or scraping LinkedIn is excluded or limited strictly to non-LinkedIn public sources.
- **Big Tech / Legacy IT Services / Conglomerates**: Excluded (e.g., TCS, Infosys, Wipro, FAANG India offices, mature public enterprises >5,000 employees unless clearly a separate startup).
- **Dead / Acquired-and-shuttered / Inactive**: Domains that fail to resolve, parked domains, or companies that ceased operations.
- **Paywalled / Leaked / Purchased data**: Never used.
- **Personal PII**: No personal phone numbers, home addresses, or family details. Business information only.
- **Insufficient verification**: If a candidate lacks verifiable founder names or any public momentum signal, reject and log the reason.

## 5. Volume & Quality Targets
- **Discovery pool**: 250+ raw Indian startup candidates in `/data/raw/candidates.json`.
- **Shortlisted & Enriched**: Target 80 startups and ~140 founders (minimum acceptable: 50 fully verified startups).
- **Quality over volume**: A smaller, 100%-sourced dataset is strictly preferred over padding with unverified rows.
