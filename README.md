# Footnote — Outreach with Receipts

> **Fact-grounded cold outreach for engineering candidates targeting Indian startups.**  
> Every personalised claim is footnoted to a verified public URL (`[1]`, `[2]`), every email address is classified honestly across a calibrated 5-tier evidence model, and test sends are strictly locked to `TEST_RECIPIENT_EMAIL`.

---

## Why Footnote?

Generic AI cold-email tools fail engineering candidates in two ways:
1. **Hallucinated compliments** (*"Loved your Series B"* when a company is bootstrapped or pre-seed).
2. **Fake email certainty** (marking Google Workspace catch-all domains or blocked Microsoft 365 probes as "verified").

**Footnote** flips both:
- **Zero invented claims**: Every personalisation line is backed by a structured `{ text, sourceUrl, confidence }` receipt visible in **Margin Notes** and stripped automatically before sending.
- **Honest email tiers + fallback routing**: Catch-all domains (`40/54` Google Workspace) and probe-blocked domains (Microsoft 365) are clearly marked `UNVERIFIABLE` / `UNKNOWN` rather than guessed, and routed automatically to verified official fallback channels (`careers@`, jobs boards, public X handles) with concise `~60`-word messages.

---

## Quick Start (Keyless Local Mode — Zero API Keys Required)

Footnote runs end-to-end with **zero external API keys and zero database credentials**:

```bash
npm install
npm run pipeline:offline   # Replays cached raw sources into /data/*.json + /data/last-run.json (0 keys, 0 network)
npm run dev                # Open http://localhost:3000
```

In keyless mode:
- Storage automatically uses the local repository ([lib/repo/local.js](file:///d:/Proofr/lib/repo/local.js)) seeded from `/data/*.json`.
- Resume parsing falls back to local PDF extraction (`pdfjs-dist`) + deterministic Spikes scoring ([lib/services/cv-parser.js](file:///d:/Proofr/lib/services/cv-parser.js)).
- Draft generation uses deterministic grounded templates ([lib/services/composer.js](file:///d:/Proofr/lib/services/composer.js)).
- Test sending runs in **Dry-run mode** (renders exact payload & strips footnotes without emailing anyone).

---

## Core Product Workflow

1. **Background & Resume Upload (`/profile`)**
   - Upload a `<5 MB` PDF resume (parsed via `Gemini 3.5 Flash Lite` when `GEMINI_API_KEY` is configured, or `pdfjs-dist` locally) or load the demo persona (`Aarav Mehta`).
   - Extracts `college`, `pastCompanies`, `skills`, and top 5 proof-of-work **Spikes**.
2. **Discover & Rank Founders (`/discover`)**
   - Ranks **110 founders across 60 curated Indian startups** (`0–100`) deterministically across 8 dimensions (college/alumni overlap, past companies, tech stack, Spike keywords, sector/city/stage fit, hiring & entry-level bonus, dated 18-month public hooks).
   - Filter by Sector, City, Entry-level hiring, or Proof label; click any row to inspect the full **Founder Dossier Popup** (match receipts, sourced facts, hooks, open roles, and **Proof Panel**).
3. **Target Lists (`/lists`)**
   - Organize shortlisted founders by thesis/city, open the same dossier popup from any row, or generate drafts in bulk.
4. **Review Studio & Safe Test Send (`/drafts`)**
   - **Router-gated Composer**: Drafts `<120`-word emails with numbered receipts (`[1]`, `[2]`) for `T1`–`T3`, and `~60`-word fallback-channel outreach for `T4`/`T5`/unverified founders.
   - Live Quality Linter (word count, footnote presence, zero clichés/placeholders, clear CTA) + 4 tones (`Crisp`, `Warm`, `Builder`, `Research`).
   - Safe Brevo integration locks delivery **exclusively** to `process.env.TEST_RECIPIENT_EMAIL`.
5. **Track Outreach & Follow-ups (`/outreach`, `/follow-ups`, `/analytics`)**
   - Kanban + table pipeline (`Drafted → Test sent → Contacted → Replied → Chat booked → Closed`), auto-queued Day +3 / +7 / +14 follow-up drafts (never auto-sent), and SVG funnel/dataset charts.

---

## Data Sourcing & Curation Rules

All dataset records originate **strictly from public, unauthenticated sources** (zero LinkedIn scraping, zero logins, zero search-engine automation, zero paid/leaked databases):

| Source | What it Provides | Count / Coverage |
|---|---|---|
| **YC Open Directory & Pages** | Founder bios (`education`, `pastCompanies`), batch funding, X handles, launches | 218 candidates; 60 curated startups / 110 founders |
| **Non-YC VC Portfolios & Bootstrapped** | Peak XV, Accel, Lightspeed, Blume, Nexus, Elevation, bootstrapped SaaS pool | 61 non-YC candidates in `/data/raw/candidates.json` |
| **Official Company Pages & Feeds** | `/privacy`, `/terms`, `/grievance`, `/contact`, `/about`, `/careers`, `/jobs`, `security.txt`, `/sitemap.xml`, RSS | **120** masked addresses (`38` personal, `82` role channels, `6` Grievance Officer notices) + `66` dated blog hooks |
| **Public ATS Boards** | Greenhouse, Lever, Ashby, YC `/jobs` open engineering & intern roles | `10 / 60` entry-level-friendly startups |
| **Hacker News Algolia API** | Public technical launch/story discussions matching startup domains | `16` dated `post` hooks |

- **Privacy**: Unmasked raw addresses live strictly in gitignored `/private/`. All tracked `/data/*.json` files contain masked addresses (`a***@yenmo.in`) verified automatically by [06-validate.mjs](file:///d:/Proofr/scripts/pipeline/stages/06-validate.mjs).

---

## 5-Tier Email Classification & Calibration

Footnote classifies each founder into a calibrated tier and assigns **one primary masked address**:

| Tier | UI Stamp | Count (`n = 110`) | Channel Rule | Evidence |
|---|---|---:|---|---|
| `T1_published_official` | `CONFIRMED` | **1** | Direct email (`<120w`) | Named founder / Grievance Officer address published directly on an official page |
| `T2_handshake_accepted` | `HANDSHAKE` | **26** | Direct email (`<120w`) | Read-only SMTP `RCPT TO` accepted on a non-catch-all MX server (`Sure`: **27/110 = 24.5%**) |
| `T3_pattern_from_2plus` | `LIKELY` | **9** | Direct email (`<120w`) | Pattern learned from `>= 2` published personal emails on the domain |
| `T4_pattern_from_1` | `LIKELY` | **17** | Fallback (`~60w`) | Single published personal email observed; routed to fallback channel cleanly |
| `T5_prior_guess` | `UNVERIFIABLE` / `UNKNOWN` / `REJECTED` | **57** | Fallback (`~60w`) | `45` catch-all domains, `11` unknown (incl. M365 `probe_unreliable` & timeouts), `1` rejected |

- **Leave-One-Out Pattern Accuracy** ([pattern-eval.json](file:///d:/Proofr/data/pattern-eval.json)): **14 / 14 (100.0%, `n = 14` across 7 domains)** with `>= 2` published personal addresses; dataset prior across `38` published personal addresses is `38 / 38` `first`.
- **Single-network & Catch-All Honesty**: Observed random-probe acceptance was `40 / 54` Google Workspace domains vs `0 / 4` Microsoft 365 and `0 / 1` Custom/Other from a single network (no independent multi-network re-test performed). Paid verification APIs (`~$8.50 / 1k` list, verify current prices) mostly return `accept-all` on catch-all domains; third-party finders (`~$17 / 1k` list, verify current prices) are excluded from the `$0` submission dataset (`n = 0`).

---

## Reusable, Idempotent Pipeline CLI

All discovery, enrichment, official-page harvesting, DNS/email intelligence, reconciliation, validation, database seeding, and reporting run via [scripts/pipeline/run.mjs](file:///d:/Proofr/scripts/pipeline/run.mjs):

```bash
npm run pipeline             # Full online run (probes & paid finders OFF by default)
npm run pipeline:offline     # Replays cached sources with ZERO network & ZERO API keys
npm run pipeline -- --help   # Inspect all flags
npm run pipeline -- --only bolna.ai --dry-run
npm run pipeline -- --stage harvest
npm run pipeline -- --probe  # Opt-in read-only SMTP RCPT check (CLI only, rate-limited)
npm run pipeline -- --finders --max-credits 50  # Optional Hunter/Prospeo on non-Sure only
```

- **Stages**: `discover` (`30d`) → `enrich` (`7d`; roles `3d`, hooks `7d`, facts `30d`) → `harvest` (`30d`) → `email-intel` (`30d`) → `reconcile` → `validate` → `seed` → `report`.
- **Idempotency**: Running `npm run pipeline:offline` twice in a row produces **0 added, 0 updated, 0 stale, 0 failed** (`=1129 unchanged`) and writes [last-run.json](file:///d:/Proofr/data/last-run.json).

---

## Optional Production Services (Neon, Clerk, Brevo, Gemini)

Copy `.env.example` to `.env.local` if connecting managed services:

1. **Neon Serverless Postgres** (`DATABASE_URL`):
   ```bash
   npm run db:migrate   # Applies db/migrations/001_initial.sql
   npm run db:seed      # Idempotent INSERT ... ON CONFLICT DO UPDATE (never touches user tables)
   npm run doctor       # Checks Neon, migrations, and environment setup
   ```
   *(If Neon is unreachable at runtime, Footnote degrades gracefully to local mode.)*
2. **Clerk Auth** (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`): Protects user workspace routes (`/profile`, `/discover`, `/lists`, `/drafts`, `/outreach`, `/follow-ups`, `/analytics`, `/settings`) while `/`, `/method`, `/privacy`, and `/remove` stay public.
3. **Brevo Transactional Email** (`BREVO_API_KEY`, `TEST_RECIPIENT_EMAIL`, optional `BREVO_SENDER_EMAIL`): All test sends route exclusively to `TEST_RECIPIENT_EMAIL` (server-enforced, `5/hr/workspace` and `50/day` global DB rate limit).
4. **Gemini 3.5 Flash Lite** (`GEMINI_API_KEY`): Optional multimodal PDF resume parser and grounded draft generator with automatic keyless fallbacks.

---

## Tech Stack & Architecture

- **Framework**: Next.js 16 (App Router, JS/JSX), Tailwind CSS v4, Zod schemas ([lib/schemas.js](file:///d:/Proofr/lib/schemas.js)).
- **Domain Services** (`lib/services/`): `cv-parser.js`, `gemini-cv.js`, `matcher.js`, `composer.js`, `router.js`, `email-intel.js`, `pattern-eval.js`, `pipeline-core.js`, `brevo.js`.
- **Storage Contract** (`lib/repo/`): `neon.js` (`@neondatabase/serverless`) + `local.js` (in-memory keyless fallback).

---

## Verification

```bash
npm run lint           # ESLint across app, components, lib, scripts, tests
npm test               # 32 unit & pipeline integration tests (including double offline idempotency)
npm run build          # Next.js production build
npm run data:validate  # Schema + zero raw email leak check
```
