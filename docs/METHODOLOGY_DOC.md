# Footnote — Methodology Document (Proofr Assignment)

*(Copy into Google Docs and share as "Anyone with the link can view". Uses the 9 required Section 4 headings in exact order.)*

---

## Approach
Cold outreach from engineering students to Indian startup founders usually fails for two reasons: generic or invented personalization (*"I loved your Series B"* when a company is bootstrapped) and opaque, unverified recipient emails.

**Footnote ("Outreach with receipts")** ([live app](https://proofr-chi.vercel.app) · [GitHub](https://github.com/Samarth-254/Proofr)) is a 5-step cold-outreach workspace for Indian startups:
1. **Background & Resume Extraction (`/profile`)**: Parses a `<5 MB` PDF resume into structured facts (`college`, `pastCompanies`, `skills`, and top 5 proof-of-work `Spikes`).
2. **Deterministic Ranking (`/discover`)**: Ranks **110 founders across 60 curated Indian startups** (`0–100`) against the candidate's facts.
3. **Sourced Dossier & Proof Panel (Popup / `/dossier/[id]`)**: Shows each founder's sourced background, dated 18-month hooks, open roles, and 5-tier email evidence.
4. **Router-Gated Drafts & Safe Test Send (`/drafts`)**: Drafts short emails (`<= 120` words for `T1`–`T3`, `~60` words for fallback channels on `T4`–`T5`), cites every claim inline (`[1]`, `[2]`) to a public source URL, lints before sending, and locks Brevo sends exclusively to `TEST_RECIPIENT_EMAIL`.
5. **Outreach & Follow-up Tracking (`/outreach`, `/follow-ups`, `/analytics`)**: Kanban/table stage tracker (`Drafted -> Test sent -> Contacted -> Replied -> Chat booked -> Closed`) with Day +3/+7/+14 follow-up drafts.

Every fact in the dataset is sourced to a public URL and spot-checked rather than inferred by an LLM.

---

## Data sourcing
- **Discovery pool (`279` candidates)**: Collected from permitted public sources only — the Y Combinator Open Directory API (`yc-oss.github.io/api/companies/all.json`: `218` candidates), curated non-YC public VC portfolio directories (Peak XV, Accel, Lightspeed, Blume, Nexus, Elevation, Addition: `55` candidates), and bootstrapped Indian SaaS pages (`6` candidates).
- **Enrichment & official-page harvesting**: Official YC company pages, company homepages, `/privacy`, `/terms`, `/grievance`, `/contact`, `/about`, `/careers`, `/jobs`, `/.well-known/security.txt`, `/humans.txt`, `/sitemap.xml` (with `robots.txt` respected), RSS feeds, public Greenhouse/Lever/Ashby ATS boards, and the Hacker News Algolia API. Zero LinkedIn scraping, zero search-engine automation, zero GitHub commit emails, and zero login-gated or purchased databases.
- **Curation & quality bar (`60` startups / `110` founders)**: Startups must have a reachable official website and at least `50%` of founders with structured `education` or `pastCompanies` from public bios; hooks are dated within 18 months (`>= 2025-06-06`).
  - **77.3%** (`85/110`) of founders have structured `education` or `pastCompanies` facts.
  - **55.0%** (`33/60`) of startups have at least one dated public hook in the last 18 months (`116` total hooks: `66` blog, `25` launch, `16` post, `9` press).
  - **10/60** startups list explicit entry-level-friendly roles (`intern`, `fresher`, `new grads ok`, `0-2 years`).
  - Excluded candidates and rejection reasons are logged transparently in `/data/raw/candidates.json`.
- **ID stability, fact lifecycle, and PII hygiene**: Startup IDs are normalized registrable domains (`startup.id = domain`), and founder IDs are `domain:normalized-full-name`. Facts carry `firstSeenAt`, `lastSeenAt`, `verifiedAt`, `runId`, and `status` (`active`, `conflict`, `stale`) via fact-level upserts. Public `/data/*.json` files store masked addresses only; raw emails live strictly in gitignored `/private/`.

### Reproducible Pipeline (`scripts/pipeline/run.mjs`)
All discovery, enrichment, official-page harvesting, DNS/email classification, leave-one-out pattern evaluation, validation, database seeding, and run reporting execute as one idempotent command:
- **Commands**: `npm run pipeline` (online, `--probe` and `--finders` OFF by default) and `npm run pipeline:offline` (100% offline replay from cached `/data/raw/*` with zero API keys and zero network calls).
- **Stages**: `discover` (`30d` TTL) → `enrich` (`7d`; roles `3d`, hooks `7d`, facts `30d`) → `harvest` (`30d`) → `email-intel` (`30d`) → `reconcile` → `validate` → `seed` → `report`.
- **Flags**: `--stage <name>`, `--only <domain>`, `--dry-run`, `--force`, `--offline`, `--probe` (opt-in CLI-only SMTP check), `--finders` (opt-in Hunter/Prospeo on non-`Sure` only), `--max-credits <n>`.
- **Idempotency**: Running `npm run pipeline:offline` twice in a row produces **0 added, 0 updated, 0 stale, 0 failed** (`=1129 unchanged`), writing `/data/last-run.json`.

---

## Email-finding method
Footnote classifies every founder into a calibrated 5-tier model and assigns **one** primary masked address plus `tier`, `evidence`, `mxProvider`, `isCatchAll`, `verifiedAt`, and a recommended fallback channel:

1. **`T1_published_official`** (*Sure* · `confirmed`): Named founder address directly published on an official company page (`1 / 110 = 0.9%` — Grievance Officer `Aryan Agarwal` on `yenmo.in/terms`).
2. **`T2_handshake_accepted`** (*Sure* · `handshake_accepted`): Read-only SMTP `RCPT TO` accepted (`250`) on a **non-catch-all** server where negative controls rejected (`26 / 110 = 23.6%`). **Combined `Sure` (`T1 + T2`): `27 / 110 (24.5%)`.**
3. **`T3_pattern_from_2plus`** (`likely`): Domain local-part pattern learned from `>= 2` published personal addresses on the domain (`9 / 110 = 8.2%`).
4. **`T4_pattern_from_1`** (`likely`, routed to fallback channel): Pattern learned from `1` published personal address (`17 / 110 = 15.5%`).
5. **`T5_prior_guess`** (`catch_all_unverifiable` / `unknown` / `rejected`, routed to fallback channel): Dataset prior (`first`) where the domain is catch-all or probe-unverified (`57 / 110 = 51.8%`: `45` catch-all `UNVERIFIABLE`, `11` `UNKNOWN`, `1` `REJECTED`).

- **Harvest & calibration highlights**:
  - Official-page harvesting collected **120** masked addresses in `/data/public-emails.json` (`38` personal + `82` role channels such as `careers@` / `founders@`, plus `6` Grievance Officer notices).
  - **DNS & Microsoft 365**: `59/60` domains had valid MX (`53` Google Workspace, `4` M365, `2` Custom/Other). Microsoft 365 rejected known positive controls and is flagged **`probe_unreliable`** (any M365 SMTP rejection maps to `unknown`).
  - **Positive-control accuracy**: Evaluated **only on domains where the random negative control rejected** (`n = 2` non-catch-all domains with cached published official controls in the dataset; M365 rejected `0/1`, verifying `probe_unreliable`). Catch-all positive controls are excluded because catch-all servers accept every probe trivially.
  - **Catch-all rates by provider**: Observed random-probe acceptance was `40/54` Google Workspace domains, `0/4` Microsoft 365 domains, and `0/1` Custom/Other domains. All probes were run from a single network (independent multi-network re-tests were **not** performed); possible causes include domain-level catch-all routing, provider deferred-reject policies, or single-IP reputation — no single cause is asserted.
  - **Leave-one-out pattern accuracy (`lib/services/pattern-eval.js`)**: Evaluated across domains with `>= 2` published personal addresses (`cardboard.ai`, `superkalam.com`, `ziffyhomes.com`, `mayalabs.io`, `koshex.com`, `hiration.com`, `ramain.ai`): **14 / 14 (100.0%, `n = 14` across `7` domains)**. Across all `38` published personal addresses, the dataset prior is **38 / 38 `first`**.
  - **Third-party finder baseline (`--finders`)**: Optional Hunter/Prospeo adapters (`lib/services/finders/`) are OFF by default (`n = 0` in the submission dataset to keep the pipeline `$0` and key-free).
- **Cost per 1,000 founders *(assumptions — verify current list prices)***:
  - **Independent pipeline (`T1`–`T5`)**: **\$0 API cost** (`27/110` `Sure` `T1/T2`, `9/110` `T3`, `17/110` `T4`, and `57/110` `T5` routed safely via fallback channels).
  - Applied **only to founders who are not T1/T2 (`83/110 = 75.5%`)**:
    - **Verification API (~\$8.50 / 1,000 checks list price — verify current prices)**: Blended **~\$6.41 / 1,000 founders** at 1 check/founder; however, third-party verifiers mostly return `accept-all` on catch-all Workspace domains, so paid verification does **not** resolve that group.
    - **Finder Credits (~\$17.00 / 1,000 credits list price — verify current prices)**: Blended **~\$12.83 / 1,000 founders** across the non-T1/T2 share (cached per `(provider, name, domain)` so credits are never billed twice).

---

## Matching and personalisation
- **Deterministic 8-dimension matcher (`lib/services/matcher.js`)**: Ranks founders `0–100` using institution overlap, past companies, stack/skills, Spike keywords, sector/city/stage preferences, active hiring & entry-level bonus, and recent 18-month hooks. Every score point carries its exact source URL.
- **Router-gated composer (`lib/services/composer.js` + `lib/services/router.js`)**:
  - **T1–T3 (`36/110`)**: Drafts a tailored `<120-word` email with numbered source receipts (`[1]`, `[2]`) and runs a live quality linter (length, citation check, zero clichés/placeholders, clear CTA).
  - **T4–T5 / `unknown` (`74/110`)**: Recommends the highest-priority fallback channel with a verified `sourceUrl` (published role address > careers page > public X profile > official contact page) and drafts a concise **~60-word** routing message rather than presenting an unverified guess as deliverable.

---

## Tools and AI used
- **Gemini 3.5 Flash Lite (`gemini-3.5-flash-lite`)** *(optional via `GEMINI_API_KEY` env var)*:
  - **Multimodal PDF CV parsing** (`app/api/cv-upload/route.js` + `lib/services/gemini-cv.js`): Sends the uploaded PDF as `inlineData` with a structured schema to extract `college`, `pastCompanies` (filtering out dev tools), `skills`, and top 5 `Spikes`.
  - **Grounded draft copy** (`lib/services/composer.js`): Writes tone-matched drafts strictly constrained to the provided numbered `footnotes` array.
  - **Keyless / open-source fallback**: Automatically falls back to the local PDF text parser (`pdfjs-dist`) and deterministic grounded templates when `GEMINI_API_KEY` is omitted, keeping the app and `npm run pipeline:offline` 100% runnable with zero keys.
- **AI coding tools**: Used AI coding assistance for Next.js App Router scaffolding, deterministic pipeline scripts, Tailwind UI polish, and Node `node:test` suites (`32/32` passing).

---

## Tech stack and architecture
- **Frontend & API**: Next.js 16 (App Router, JS/JSX), Tailwind CSS v4, Lucide React icons, Zod schema validation (`lib/schemas.js`), `pdfjs-dist`.
- **Database**: Neon Serverless Postgres (`@neondatabase/serverless`) with plain SQL migrations (`db/migrations/001_initial.sql`) and idempotent `INSERT ... ON CONFLICT DO UPDATE` seeding (`scripts/pipeline/stages/07-seed.mjs`, marking missing founders `active: false` without touching user tables `profiles`, `drafts`, `pipeline`, `lists`, `send_log`), plus automatic in-memory local JSON fallback (`lib/repo/local.js`).
- **Auth & Sending**: Clerk auth (`@clerk/nextjs`) paired with workspace persistence, Brevo Transactional API (`lib/services/brevo.js`) locked server-side to `TEST_RECIPIENT_EMAIL` (with `5/hr/workspace` and `50/day` global DB rate limits + Dry-run mode when unconfigured). Live `--probe` and `--finders` are CLI-only.
- **Hosting**: Vercel (`https://proofr-chi.vercel.app`) with `/tmp` handling for serverless PDF uploads.

---

## Costs
- **Development / MVP (current)**: **\$0/month** — Neon free tier, Brevo free tier (300/day), Vercel Hobby, Clerk free dev tier, Gemini Flash Lite low/free tier, and **\$0** third-party email API spend (`n = 0`).
- **At scale (`1,000` active candidates / ~10,000 drafts & checks/month)**:
  - **LLM (`Gemini 3.5 Flash Lite`)**: ~**\$1–\$2/month** (~1,500 tokens/CV + ~800 tokens/draft), or **\$0** using open-source `pdfjs-dist` + templates.
  - **Infra (`Neon Postgres + Vercel Pro`)**: ~**\$39/month** fixed infra.
  - **Email discovery / verification**: **\$0** for `T1`–`T3` + fallback routing (`32.7%` direct + fallback channels); optional **~\$12.83 per 1,000 founders** blended for third-party finder credits applied only to non-`Sure` (`83/110`) founders (verification APIs at ~\$6.41/1k blended add little value on Workspace catch-all domains).

---

## Limitations and trade-offs
1. **Coverage by tier (`110` founders)**: `1` `T1`, `26` `T2` (`27` `Sure`), `9` `T3`, `17` `T4`, `57` `T5`. Without paid credits or manual outreach, `51.8%` stay `T5` catch-all/unverified and route via fallback channels.
2. **Catch-all dominance & single-network probes**: `40/54` Google Workspace domains accepted random negative probes from a single network; independent multi-network re-testing was not conducted.
3. **Provider probe unreliability**: Microsoft 365 (`4/60` domains) blocks unauthenticated `RCPT TO` probes even for known valid addresses, forcing `unknown`.
4. **YC-only curated cohort skew & third-party URL artifact**: All `60/60` curated startups come from YC India (because YC exposes richer structured founder bios/launches without scraping LinkedIn); one company (`RecordBook`) listed a `play.google.com` URL on YC, producing `google.com` as its registrable domain.
5. **City & role skew**: Heavy Bengaluru concentration and only `10/60` startups advertising explicit entry-level/intern roles (`intern`, `fresher`, `new grads ok`, `0-2 years`).
6. **Serverless PDF storage**: On Vercel, `app/api/cv-upload/route.js` uses `os.tmpdir()` (ephemeral across cold starts), while extracted profile facts & Spikes persist permanently in Neon Postgres; production file retention would use S3/R2.

---

## Beyond the product
If I were taking Footnote forward as founding engineer beyond Mapped:
1. **Warm-path & alumni graph**: Map 2nd-degree overlapping universities, prior companies, and community cohorts between candidates and founders to surface warm-intro paths alongside cold emails.
2. **Daily signal watcher**: Poll GitHub releases, YC launches, and Greenhouse/Ashby/Lever boards automatically to alert candidates the day a startup opens an entry-level role or ships something matching their Spikes.
3. **Interactive proof-of-work micro-pages**: Generate a tailored, read-only 1-page `/pitch/<id>` URL (linking the candidate's verified Spikes directly to the startup's public tech stack or open roles) instead of attaching generic PDFs.
4. **Reply-calibrated matcher weights**: Close the feedback loop between `Outreach` outcome stages (`Replied`, `Chat booked`) and the deterministic matcher weights to learn which hook recency windows and channel types (`T1`–`T3` vs role emails vs X) convert best.
