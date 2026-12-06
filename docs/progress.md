# Footnote — Build Progress Log

## Phase A — Intensive Data Collection
- [x] Repo initialized (`git init`, `.gitignore`, `.env.example`, `jsconfig.json`)
- [x] Tooling & minimal Next.js scaffold (`lint`, `test`, `build`)
- [x] A1: `/docs/selection-rules.md`
- [x] A2: Discover 250+ Indian startup candidates -> `/data/raw/candidates.json` (279 candidates)
- [x] A3: Enrich shortlisted startups & founders with sourced facts (80 startups, 158 founders)
- [x] A4: Curate final dataset, log rejections, `/docs/data-sourcing.md`, `npm run data:validate`
- [x] A5: `scripts/email-intel.mjs` + `/lib/services/email-intel.js` + `/data/email-benchmark.json` + `/docs/email-benchmark.md` + unit tests
- [x] A6: Stop Gate report & approved with A.5 conditions
- [x] A.5: Structured edu/pastCompanies (77.3%), 18m dated hooks (55.0%), entry-level roles (10), calibrated email-intel, 40/40 URL check

## Phase B — Product (Complete)
- [x] B0: DB migrations, Neon + Local repo adapters, contract tests, signed workspace cookie, `npm run doctor`, DB-backed rate limit
- [x] B1: Design system ("The Annotated Manuscript") + 11-section app shell + `/design`
- [x] B2: Profile (client-side PDF parsing, What we read, 3 questions, 5 Spikes, demo persona)
- [x] B3: Discover + Dossier (deterministic matcher + ledger + dossier drawer/page)
- [x] B4: Lists (create/rename/delete, add/remove, export)
- [x] B5: Drafts + Brevo (bulk generate, 3-pane editor, footnotes, margin notes, linter, test-send guardrail)
- [x] B6: Outreach + Follow-ups (board/table, day 3/7/14 drafts, export, bell, activity)
- [x] B7: Desk + Analytics (real data + hand-built SVG charts)
- [x] B8–B10: Data room, Settings, `/`, `/method` (live DNS), `/privacy`, `/remove`, polish, README, tests
