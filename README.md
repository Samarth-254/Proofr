# Footnote — Outreach with Receipts

A fact-grounded cold outreach workspace for engineering candidates targeting founders of Indian startups. Every personalized claim in an email draft is footnoted to a verified public source URL; unverified facts are never invented or used.

---

## 3-Command Setup (Keyless Local Mode)

```bash
npm install
npm run doctor   # verify environment & keyless mode
npm run dev      # open http://localhost:3000
```

In keyless mode, Footnote automatically uses its in-memory local repository seeded from `/data/*.json` and runs Brevo test-sending in **Dry-run mode** (rendering the exact email payload without sending mail).

---

## Neon Postgres in 5 Steps (Optional for Production)

1. Create a free project at [neon.tech](https://neon.tech) and copy the **pooled** connection string (`postgres://...`).
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and a 32+ char `SESSION_SECRET`.
3. Run `npm run db:migrate` to apply `/db/migrations/001_initial.sql`.
4. Run `npm run db:seed` to load `/data/startups.json`, `/data/founders.json`, and `/data/email-benchmark.json`.
5. Run `npm run doctor` to confirm `Neon connection: OK` and all migrations `applied`.

*(If Neon is unreachable at runtime, Footnote degrades gracefully to local mode with a visible banner rather than crashing.)*

---

## Brevo Transactional Email Setup (Optional)

1. Create a free Brevo account and generate an API v3 key.
2. **Verify your sender email** in Brevo (*Senders, Domains & Dedicated IPs -> Senders*).
3. Add `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME=Footnote`, and `TEST_RECIPIENT_EMAIL` (your own email) to `.env.local`.
4. Test sends are prefixed with `[Footnote test]`, tagged `footnote-test`, and include `X-Footnote-Test: true`.

---

## Safety Model

- **Zero real-founder sends**: `app/api/send-test/route.js` and `lib/services/brevo.js` route **exclusively** to `process.env.TEST_RECIPIENT_EMAIL` read server-side. Any client-supplied recipient field is ignored (verified by unit tests).
- **DB-backed rate limiting**: Max **5 test sends per workspace per hour** and **50/day globally**, persisted in `send_log`.
- **No raw founder emails in Git or Neon**: Raw domain patterns live in gitignored `/private/`. Public `/data/*.json` and Neon store masked emails (`p***@domain`) and evidence summaries only.
- **Client-side CV parsing**: PDFs (<5 MB) are parsed in-browser via `pdfjs-dist`; raw PDFs are never uploaded.
- **Anonymous workspace identity**: Signed `httpOnly` `SameSite=Lax` HMAC cookie (`SESSION_SECRET`) paired with a human-readable workspace code (`FN-XXXX-XXXX`) in Settings. *(Trade-off: real OAuth/magic-link auth is the scale-up path.)*

---

## Architecture

```
Browser (Next.js App Router + Tailwind + pdfjs-dist)
  ├── Public: /, /method (live DNS), /privacy, /remove
  └── App Shell (11 sections): /desk, /profile, /discover, /dossier/[id],
                               /lists, /drafts, /outreach, /follow-ups,
                               /analytics, /data-room, /settings
         │
         ▼  (Zod-validated Route Handlers: app/api/*)
Framework-Agnostic Services (lib/services/*)
  ├── cv-parser.js      (client-side heuristic + Spikes scorer)
  ├── matcher.js        (deterministic 8-dimension scorer)
  ├── composer.js       (4-tone <120w footnoted drafter + linter)
  ├── brevo.js          (TEST_RECIPIENT_EMAIL guardrail + dry-run)
  └── email-intel.js    (DNS MX/SPF/DMARC + polite SMTP RCPT)
         │
         ▼  (Shared Repo Contract: lib/repo/*)
  ├── neon.js           (@neondatabase/serverless, plain SQL)
  └── local.js          (in-memory fallback seeded from /data/*.json)
```

---

## 3-Minute Demo Script

1. Open `/` — click the highlighted footnote markers on the live annotated sample email.
2. Open `/profile` — click **Load Demo Persona** (or upload a <5 MB PDF CV) and click **Save Profile**.
3. Open `/discover` — inspect ranked founders with large serif rank numerals, filter by `AI` or `Entry-level`, select 3 founders, and click **Generate Drafts**.
4. In `/drafts` — switch tones (`Crisp` / `Builder`), inspect the **Margin Notes** receipts and **Quality Linter**, and click **Dry-Run Test Send** (or **Send Test to Owner** if Brevo is configured).
5. Open `/outreach` and `/follow-ups` — see the pipeline updated to `Test sent` and day 3/7/14 follow-up drafts queued.
6. Open `/data-room` and `/method` — inspect rejected candidates, calibration controls, and run a live DNS check.

---

## Vercel Deployment Notes

- Set `DATABASE_URL`, `SESSION_SECRET`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `TEST_RECIPIENT_EMAIL`, and `NEXT_PUBLIC_REMOVAL_EMAIL` in Vercel Project Settings -> Environment Variables.
- Run `npm run db:migrate && npm run db:seed` against your Neon `DATABASE_URL` before promoting to production.
- Commands: `npm run lint`, `npm test`, `npm run build`, `npm run data:validate`, `npm run doctor`.
