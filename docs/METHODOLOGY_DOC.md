# Footnote — Methodology Document (Proofr Assignment)

---

## Approach
Cold outreach from engineering students to Indian startup founders usually fails for two reasons: generic or invented personalization ("I loved your Series B" when a company is bootstrapped) and opaque, unverified recipient emails.

**Footnote ("Outreach with receipts")** is a 5-step cold-outreach workspace for Indian startups. Step 1 parses the candidate's resume PDF into structured facts (`education`, `pastCompanies`, `skills`, and top 5 `Spikes`). Step 2 deterministically ranks 110 founders across 60 curated startups against those facts. Step 3 shows each founder's sourced dossier and email-tier Proof Panel. Step 4 generates short (`<= 120` words for T1–T3 emails, `~60` words for fallback channels on T4–T5/unknown) tailored drafts where every claim carries an inline footnote (`[1]`, `[2]`) linked to its source URL. Step 5 tracks outreach stages (`Drafted -> Test sent -> Contacted -> Replied -> Chat booked -> Closed`) with day 3/7/14 follow-up drafts. Every fact in the dataset is sourced to a public URL and spot-checked rather than inferred by an LLM.

---

## Data sourcing
- **Discovery pool (279 candidates)**: Collected from permitted public sources only — the Y Combinator public directory API (`yc-oss.github.io/api/companies/all.json`), official company websites (including `/privacy`, `/terms`, `/grievance`, `/contact`, `/about`, `/careers`, `/jobs`, `/press`, `/media`, `/.well-known/security.txt`, `/humans.txt`, `/sitemap.xml` with `robots.txt` respected), RSS feeds, public Greenhouse/Lever/Ashby ATS boards, and the Hacker News Algolia API. Zero search-engine scraping, zero LinkedIn scraping, zero GitHub commit emails, and zero login-gated or purchased databases.
- **Curation & quality bar (60 startups / 110 founders)**: Startups must have a reachable official website and at least 50% of founders with structured `education` or `pastCompanies` from public bios; hooks are dated within 18 months (`>= 2025-06-06`).
  - **77.3%** (85/110) of founders have structured `education` or `pastCompanies` facts.
  - **55.0%** (33/60) of startups have at least one dated public hook in the last 18 months.
  - **10/60** startups list explicit entry-level-friendly roles (`intern`, `fresher`, `new grads ok`, `0-2 years`).
  - Excluded candidates and rejection reasons are logged in `/data/raw/candidates.json` and viewable in the Data Room.
- **ID stability, fact lifecycle, and PII hygiene**: Startup IDs are normalized registrable domains (`startup.id = domain`), and founder IDs are `domain:normalized-full-name`. Facts carry `firstSeenAt`, `lastSeenAt`, `verifiedAt`, `runId`, and `status` (`active`, `conflict`, `stale`) via fact-level upserts. Public `/data/*.json` files never store unmasked personal addresses; raw patterns live strictly in gitignored `/private/`.

---

## Pipeline
Footnote's data and email pipeline runs as one reusable, idempotent command:

```bash
npm run pipeline            # Full online run (probes & paid finders OFF by default)
npm run pipeline:offline    # 100% reproducible offline replay from cached /data/raw/* (zero keys, zero network)
```

- **Stages (`scripts/pipeline/stages/*.mjs`)**: `discover` (30d TTL) -> `enrich` (7d TTL stage; 3d hiring roles, 7d hooks, 30d facts) -> `harvest` (30d TTL) -> `email-intel` (30d TTL) -> `reconcile` -> `validate` -> `seed` -> `report`.
- **Supported flags**:
  - `--stage <name>` (run a single stage)
  - `--only <domain>` (target one startup domain)
  - `--dry-run` (compute stats without writing `/data/*.json` or Neon)
  - `--force` (bypass TTLs)
  - `--offline` (zero network; replay cached pages & DNS cache)
  - `--probe` (opt-in live read-only SMTP `RCPT TO` check; OFF by default, port-25 pre-check, never invoked by the web app)
  - `--finders` (opt-in Hunter/Prospeo lookup on non-`Sure` founders only; OFF by default)
  - `--max-credits <n>` (cap finder credits spent; responses cached in `/private/finder-cache` by provider + name + domain so credits are never paid twice)
- **Idempotency & run reports**: Every run writes `/data/runs/<timestamp>.json` and updates `/data/last-run.json` with per-stage counts (`added`, `updated`, `unchanged`, `stale`, `failed`), durations, credits spent, and errors. Running `npm run pipeline:offline` twice in a row produces zero data changes on the second pass. A reviewer can reproduce all dataset artifacts offline with zero API keys and zero database credentials via `npm run pipeline:offline`.

---

## Email-finding method
Footnote classifies every founder using a strict 5-tier model and assigns **one** primary masked address plus `tier`, `evidence`, `mxProvider`, `isCatchAll`, `verifiedAt`, and a recommended fallback channel:

1. **`T1_published_official`** (*Sure* · `confirmed`): Named founder address directly published on an official company page.
2. **`T2_handshake_accepted`** (*Sure* · `handshake_accepted`): SMTP `RCPT TO` accepted (`250`) on a **non-catch-all** server where controls pass and probing is reliable.
3. **`T3_pattern_from_2plus`** (`likely`): Domain local-part pattern learned from `>= 2` published personal addresses on the same domain.
4. **`T4_pattern_from_1`** (`likely`, unverified — routed to fallback channel): Pattern learned from `1` published personal address.
5. **`T5_prior_guess`** (`catch_all_unverifiable` / `unknown` / `rejected`, unverified — routed to fallback channel): Dataset prior format (`first`) where the domain is catch-all or probe-unverified.

- **Observed tier distribution (110 founders across 60 domains, independent layers only)**:
  - `T1_published_official`: **1 (0.9%)**
  - `T2_handshake_accepted`: **26 (23.6%)** -> **Sure (T1 + T2): 27 / 110 (24.5%)**
  - `T3_pattern_from_2plus`: **9 (8.2%)**
  - `T4_pattern_from_1`: **17 (15.5%)**
  - `T5_prior_guess`: **57 (51.8%)**
- **DNS & probe reliability**: `59/60` domains had MX (`53` Google Workspace, `4` M365, `2` Custom/Other). Microsoft 365 rejected known positive controls and is flagged **`probe_unreliable`**: any SMTP rejection on M365 is mapped to `unknown` with an explicit reason rather than `rejected`.
- **Positive-control accuracy**: Positive-control accuracy is evaluated **only on domains where the random negative control was rejected** (non-catch-all domains; `n = 2` non-catch-all domains with published personal controls in the offline replay dataset, plus M365 controls rejected `0/1` verifying `probe_unreliable`). Catch-all positive controls are excluded because any catch-all server accepts every probe trivially.
- **Catch-all rates by provider**: Observed random-probe acceptance in the benchmark was `40/54` Google Workspace domains, `0/4` Microsoft 365 domains, and `0/1` Custom/Other domains. All probes were executed from a single network; re-tests from an independent external network were **not** run. Possible causes include domain-level catch-all routing, provider deferred-rejection policies, or single-IP probe reputation — no single cause is asserted as definitive.
- **Leave-one-out pattern accuracy (`lib/services/pattern-eval.js`)**: Evaluated across domains with `>= 2` published personal addresses (`cardboard.ai`, `superkalam.com`, `ziffyhomes.com`, `mayalabs.io`, `koshex.com`, `hiration.com`, `ramain.ai`): **14 / 14 (100.0%, n = 14 across 7 domains)**. Across all `38` published personal addresses harvested in `/data/public-emails.json`, the dataset prior is **38 / 38 `first`**.
- **Third-party baseline (`--finders`)**: Hunter.io / Prospeo adapters live in `lib/services/finders/` behind `--finders` and `--max-credits`, disabled by default (`n = 0` in the baseline dataset when keys are unset). When enabled, third-party results are stored separately in `thirdParty` and `/data/baseline-thirdparty.json` as an agreement baseline and never overwrite the independent tier.
- **Cost-per-1,000-founders model *(assumptions — verify current prices)***:
  - Independent Footnote pipeline (`T1`–`T5`): **\$0 API cost** (resolves `27/110 = 24.5%` to `Sure` `T1/T2`, `9/110` to `T3`, `17/110` to `T4`, and routes `T4/T5` safely via fallback channels).
  - Applied **only to founders who are not T1/T2** (`83/110 = 75.5%`):
    - **Verification API (~$8.50 / 1,000 checks list price — verify current prices)**: Blended `~$6.41 / 1,000 founders` at 1 check/founder; however, third-party verifiers mostly return `accept-all` on catch-all domains, so paid verification does **not** resolve the majority Workspace catch-all group.
    - **Finder Credits (~$17.00 / 1,000 credits list price — verify current prices)**: Blended `~$12.83 / 1,000 founders` across the non-T1/T2 share (strictly cached per `(provider, name, domain)` so lookups are never billed twice).

---

## Matching and personalisation
- **Deterministic 8-dimension matcher (`lib/services/matcher.js`)**: Ranks founders `0–100` using institution overlap, past companies, stack/skills, Spike keywords, sector/city/stage preferences, active hiring & entry-level bonus, and recent 18-month hooks.
- **Router-gated composer (`lib/services/composer.js` + `lib/services/router.js`)**:
  - **T1–T3**: Drafts a tailored `<120-word` email with numbered source receipts (`[1]`, `[2]`) and runs the live linter.
  - **T4–T5 / `unknown`**: Recommends the highest-priority fallback channel with a verified `sourceUrl` (published role address > careers page > public X profile > official contact page) and drafts a shorter **~60-word** fallback message instead of presenting a T4/T5 address as verified.

---

## Tools and AI used
- **Gemini 3.5 Flash Lite (`gemini-3.5-flash-lite`)** *(optional via `GEMINI_API_KEY` env var)*:
  - Multimodal PDF CV parsing (`app/api/parse-resume/route.js`) extracting `college`, `pastCompanies`, `skills`, and top 5 `Spikes`.
  - Grounded draft copy generation strictly constrained to passed source footnotes.
  - Automatically falls back to the local PDF text parser (`pdfjs-dist`) and grounded template drafter when `GEMINI_API_KEY` is absent or a request fails, keeping `pipeline:offline` and tests 100% keyless.

---

## Tech stack and architecture
- **Next.js 16 (App Router)** in JavaScript (`.js`/`.jsx`) with Zod validation (`lib/schemas.js`) and Tailwind CSS.
- **Neon Serverless Postgres (`@neondatabase/serverless`)** with plain SQL migrations (`db/migrations/001_initial.sql`) and idempotent `INSERT ... ON CONFLICT DO UPDATE` seeding (`scripts/pipeline/stages/07-seed.mjs`, never touching user tables `profiles`, `drafts`, `pipeline`, `lists`, `send_log`), plus automatic local JSON fallback (`lib/repo/local.js`).
- **Auth & safe send**: Clerk auth + workspace storage, server-only `TEST_RECIPIENT_EMAIL` guardrail in Brevo (`lib/services/brevo.js`), DB-backed rate limiting (`5/hr`, `50/day`), and Dry-run mode when unconfigured. Live `--probe` and `--finders` are CLI-only and never callable from the web app.

---

## Limitations and trade-offs
1. **Coverage by tier (`110` founders)**: `1` `T1` (`Sure`), `26` `T2` (`Sure`), `9` `T3`, `17` `T4`, `57` `T5`. Most founders remain unverified at the inbox level without third-party credits or manual confirmation.
2. **Catch-all dominance & single-network probes**: `40/54` Google Workspace domains accepted random negative probes from a single network; independent multi-network probe verification was not conducted.
3. **Provider probe unreliability**: Microsoft 365 (`4/60` domains) rejects unauthenticated `RCPT TO` probes even for valid addresses, forcing `unknown` classification.
4. **YC-only curated cohort skew**: All `60/60` active startups in the curated cohort come from YC India (richer public bios/launch metadata).
5. **Bengaluru & entry-level skew**: Heavy concentration in Bengaluru, and only `10/60` startups expose explicit entry-level/intern roles (`intern`, `new grads ok`, `0-2 years`).
