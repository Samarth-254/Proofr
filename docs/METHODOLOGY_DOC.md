# Footnote — Methodology Document (Proofr Assignment)

*(Copy-ready for Google Docs with the exact 9 headings required in Section 4 of the Assignment Brief.)*

---

## Approach
Mapped (`mpped.com`) solves cold outreach for investment banking candidates by turning a resume into ranked targets and short personalized emails. For Indian engineering students cold-emailing startup founders, generic AI outreach fails for two reasons: hallucinated compliments ("I loved your Series B" when the company is bootstrapped) and opaque match scores.

I built **Footnote ("Outreach with receipts")**: a 5-step cold-emailing workspace built specifically for Indian startups. Step 1 is a distraction-free resume upload that extracts structured facts (`education`, `pastCompanies`, `skills`, and top 5 proof-of-work `Spikes`). Step 2 ranks 110 founders across 60 Indian startups deterministically against those facts. Step 3 shows each founder's sourced dossier and email-confidence ladder. Step 4 generates short (<120-word) tailored emails where every personal claim carries a footnote (`[1]`, `[2]`) linked to its source URL (and stripped on send). Step 5 tracks outreach stages (`Drafted → Test sent → Contacted → Replied → Chat booked → Closed`) with day 3/7/14 follow-up drafts.

---

## Data sourcing
- **Discovery pool (279 candidates)**: Collected exclusively from permitted public sources — the Y Combinator public directory API (`yc-oss.github.io/api/companies/all.json`), official company websites and `/sitemap.xml` / RSS feeds, public ATS job-board APIs (Greenhouse, Lever, Ashby), public VC portfolio directories (Blume, Peak XV, Accel, Lightspeed), and the Hacker News Algolia API. Zero LinkedIn scraping, zero logins, zero purchased databases.
- **Curation & Quality Gate (80/158 → 60/110)**: An initial pass yielded 80 startups and 158 founders. To eliminate sparse profiles and stale context, I enforced a stricter curation bar: `>= 50%` of each startup's founders must have structured `education` or `pastCompanies` from public bios, and hooks are strictly dated within the last 18 months (`>= 2025-06-06`). This produced **60 startups and 110 founders**:
  - **77.3%** (85/110) of founders have structured `education` or `pastCompanies` facts.
  - **55.0%** (33/60) of startups have at least one dated public hook in the last 18 months.
  - **10/60** startups have explicit entry-level-friendly roles (`new grads ok`, `intern`, `fresher`, `0-2 years`).
  - All 77+ excluded candidates and rejection reasons are logged in `/data/raw/candidates.json` and viewable in the in-app Data Room.
- **URL & PII hygiene**: An automated validator (`npm run data:validate`) checks Zod schemas, verifies 40/40 sampled source URLs resolve HTTP 200, and guarantees zero raw founder emails exist in `/data/*.json` (raw email patterns live strictly in gitignored `/private`).

---

## Email-finding method
Footnote implements a read-only, multi-signal **Evidence Ladder** (`confirmed_public` > `pattern_inferred` > `smtp_accepted_non_catchall` > `api_verified` > `guess`):
1. **Public page extraction**: Scan official company pages for published addresses (stored masked as `p***@domain`) to learn the domain's local-part pattern (`first`, `first.last`, `flast`, etc.).
2. **DNS hygiene (`node:dns`)**: Inspect `MX` (provider detection: Google Workspace, Microsoft 365, Zoho, Custom), `SPF` (`v=spf1`), and `DMARC` (`v=DMARC1`). Across 60 unique domains: 60/60 had valid MX (54 Google Workspace, 4 M365, 2 Custom/Other).
3. **Catch-all & polite SMTP `RCPT TO` probe**: Test outbound port 25 reachability once; for each domain (1 connection per domain, never sending `DATA`, aborting immediately on `4xx` greylisting), send a random nonexistent `RCPT TO` negative control before testing up to 3 ranked patterns.
4. **Calibration & honest findings (110 founders)**:
   - Outcome mix: `catch_all_unverifiable`: **57 (51.8%)**, `handshake_accepted`: **22 (20.0%)**, `likely`: **19 (17.3%)**, `unknown`: **10 (9.1%)**, `rejected`: **1 (0.9%)**, `confirmed`: **1 (0.9%)**.
   - **Non-catch-all positive controls** (published official addresses on domains where the random negative control rejected): **10/11 (90.9%)** accepted (**10/10** on Google Workspace, **0/1** on Microsoft 365). Because M365 rejects unauthenticated `RCPT TO` probes, M365 is treated as probe-unreliable and mapped to `unknown`.
   - **Catch-all analysis**: All 40 domains accepting the random probe were on Google Workspace (`40/54` Workspace domains vs `0/5` M365/Custom). Re-testing 10 Workspace catch-all domains with a different `MAIL FROM` on the same network returned `10/10` `250`. Possible causes include domain-level catch-all routing, Workspace deferred-reject behavior, or single-IP probe effects — so Footnote honestly marks them `catch_all_unverifiable` rather than guessing.
5. **Cost per 1,000 founders** *(verify current list prices)*:
   - Footnote in-house pipeline: **\$0** direct API cost (resolves 38.2% free via public patterns + non-catch-all handshakes).
   - Commercial verifier APIs (~\$6–\$13 / 1k checks, or ~\$18–\$39 testing 3 patterns/founder) cannot bypass catch-all MX servers.
   - Commercial finder credits (~\$17+ / 1k credits): Best used in a **hybrid model** (~**\$4–\$9 / 1k founders**) ONLY on the ~51.8% `catch_all_unverifiable` / `unknown` subset after running Footnote's free pipeline first.

---

## Matching and personalisation
- **Deterministic 8-dimension Matcher (`lib/services/matcher.js`)**: Ranks all 110 founders (0–100) using alumni/college network overlap (IIT, BITS, NIT, IIIT, MAIT/DTU/NSUT/DU), past-company overlap, stack/skills overlap, Spike keyword overlap, sector/city/stage preferences, active hiring & entry-level-friendly bonus, and recent 18-month hooks. Every score point links directly to a sourced fact and `sourceUrl`.
- **Grounded Personalisation (`lib/services/composer.js`)**: Generates `<120-word` emails across 4 tones (`crisp`, `warm`, `builder`, `research`). Every fact used is passed as a numbered receipt (`[1]`, `[2]`), cited inline, and verified by a live quality linter (length <= 120 words, >= 1 footnote, zero clichés, single clear CTA). If a founder has zero usable verified facts, the composer returns `insufficientFacts: true` rather than fabricating personalisation.

---

## Tools and AI used
- **Gemini 3.5 Flash Lite (`gemini-3.5-flash-lite`)**:
  - **Multimodal PDF CV parsing**: Sends the candidate's PDF directly as `inlineData` with a strict `responseSchema` and system prompt to extract `college`, `pastCompanies` (excluding tools like Postman/GCP), `skills`, source snippets (`whatWeRead`), and top 5 `Spikes` — eliminating single-line heuristic PDF extraction failures.
  - **Tailored cold email drafting**: Generates concise, tone-matched emails strictly constrained to the provided numbered `footnotes` JSON.
- **Fallback / Open-source resilience**: Heuristic CV parser (`pdfjs-dist`) and grounded template drafter remain in place as keyless/offline fallbacks so unit tests and zero-key local runs work cleanly.

---

## Tech stack and architecture
- **Single Next.js 16 (App Router) full-stack app** in JavaScript (`.js`/`.jsx`) with Zod boundary validation, Tailwind CSS, and framework-agnostic services under `/lib/services`.
- **Database**: **Neon Serverless Postgres** (`@neondatabase/serverless`, plain SQL migrations in `/db/migrations/001_initial.sql`) paired with a shared repository contract (`lib/repo/neon.js` and `lib/repo/local.js`). If Neon is unreachable, the app degrades gracefully to in-memory local mode with a visible banner.
- **Anonymous workspace auth**: HMAC-SHA256 signed `httpOnly` `SameSite=Lax` cookie + resumable workspace code (`FN-XXXX-XXXX`).
- **Email sending & safety**: Brevo Transactional REST API (`lib/services/brevo.js`) with a server-side guardrail that routes **only** to `TEST_RECIPIENT_EMAIL` (ignoring any client recipient), DB-backed rate limiting (5/workspace/hr, 50/day global), and Dry-run mode when unconfigured.

---

## Costs
- **Development / MVP (current)**: **\$0/month** on Neon free tier, Brevo free tier (300 emails/day), Gemini free/low-cost Flash Lite tier (~\$0.10/1M input tokens), and Vercel Hobby hosting.
- **At scale (1,000 active candidates / ~10,000 drafts & checks per month)**:
  - Gemini 3.5 Flash Lite (~1,500 tokens/CV + ~800 tokens/draft): **< \$2/month**.
  - Neon Postgres Launch/Scale + Vercel Pro: **~\$39/month** fixed infra.
  - Hybrid email verification/finder credits (only for catch-all domains): **~\$4–\$9 per 1,000 founders** refreshed monthly.

---

## Limitations and trade-offs
1. **YC-skewed initial cohort**: All 60 curated startups come from Y Combinator India because YC public pages + ATS boards provide structured founder bios and dated launches without scraping LinkedIn. Expanding to non-YC Blume/Peak XV/Accel startups via official team pages is the next data batch.
2. **Catch-all dominance (51.8%)**: SMTP handshakes cannot verify individual mailboxes on Google Workspace catch-all domains; Footnote surfaces this honestly (`UNVERIFIABLE`) rather than fabricating certainty.
3. **Anonymous workspaces vs OAuth**: Signed cookies + `FN-XXXX-XXXX` codes remove login friction for the assignment demo; production scale-up would add Google/magic-link auth.
4. **Local PDF storage**: Uploaded CVs are stored in `/private/uploads` on the server filesystem for single-node simplicity; multi-instance serverless deployment would use S3/R2 signed URLs.

---

## Beyond the product
If I were the founding engineer / product owner taking Footnote beyond Mapped:
1. **Warm-path & alumni graph**: Map 2nd-degree overlapping institutions/past employers across founders and candidate cohorts to surface warm intro routes alongside cold emails.
2. **Continuous signal watcher**: A background worker polling GitHub releases, Product Hunt/YC launches, and Greenhouse/Ashby/Lever boards daily so candidates get alerted the day a target startup opens an entry-level role or ships a feature matching their Spikes.
3. **Proof-of-work micro-attachments**: Auto-generate a tailored 1-page interactive "Why I'm a fit for [Startup]" link (built from the candidate's Spikes and the startup's public tech stack/bugs/docs) to attach instead of a generic PDF.
4. **Reply-calibrated feedback loop**: Track which Spike types, hook recency windows, and tones actually earn founder replies across cohorts to re-rank the deterministic matcher weights over time.
