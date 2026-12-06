# Architecture & Engineering Decisions Log

Every significant technical, data, and product decision is recorded here with its rationale and trade-offs.

---

## D001 — JavaScript-only Next.js App Router with JSDoc + Zod
- **Decision**: Use plain JavaScript (`.js`/`.jsx`) across the entire Next.js App Router codebase, paired with JSDoc typedefs and Zod schemas at all API/data boundaries.
- **Why**: Required by project specification; keeps build/tooling simple and enforces runtime validation where static types are absent.
- **Trade-off**: Less compile-time type checking than TypeScript, mitigated by strict Zod schemas in `lib/schemas.js`, ESLint, and unit tests.

## D002 — Node built-in test runner (`node --test`)
- **Decision**: Use Node 24's native `node:test` and `node:assert/strict` for unit and contract tests.
- **Why**: Zero extra test-runner dependencies, native ESM support, fast execution in keyless environments.
- **Trade-off**: Fewer built-in mocking helpers than Vitest/Jest, mitigated by clean dependency injection in `/lib/services/*`.

## D003 — Canonical JSON Dataset in `/data` + Masked Email Split
- **Decision**: Store curated, public, non-PII startup and founder records in `/data/startups.json` and `/data/founders.json`, with only masked emails (`p***@domain.com`) and evidence summaries in `/data/email-benchmark.json`. Raw email patterns/probe results go strictly to `/private/` (gitignored).
- **Why**: Ensures no raw founder email addresses are ever committed to Git or exposed in public repo artifacts while keeping the dataset versioned and auditable.
- **Trade-off**: Local/repo clones do not contain raw email strings; test-sending in Phase B always routes strictly to `TEST_RECIPIENT_EMAIL`.

## D004 — Minimal Next.js Scaffold in Phase A
- **Decision**: Initialize minimal `app/layout.js`, `app/page.js`, and `eslint.config.mjs` during Phase A without building product UI.
- **Why**: Allows `npm run lint`, `npm test`, and `npm run build` to run and pass at the end of Phase A as required, while deferring all UI work to Phase B after the Stop Gate.
- **Trade-off**: `app/page.js` is a minimal placeholder until Phase B1/B8.
