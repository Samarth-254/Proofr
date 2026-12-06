# Email Intelligence Benchmark — Footnote Pipeline

**Scope**: `110` founders across `60` unique Indian startup domains (`60` startups).  
**Probe policy**: Polite read-only `EHLO -> MAIL FROM -> catch-all RCPT TO -> pattern RCPT TO -> QUIT` (zero `DATA`), **opt-in only via CLI `--probe`** (disabled in default `pipeline:offline` runs and never callable from the web app).

---

## 1. Tier Distribution & Evidence (Independent Layers Only, n = 110)
| Tier | Outcome Label | Count | Share | Sure? | Channel Rule |
|---|---|---:|---:|---|---|
| `T1_published_official` | `confirmed` | 1 | 0.9% | Yes | Direct email (`<120w` draft) |
| `T2_handshake_accepted` | `handshake_accepted` | 26 | 23.6% | Yes | Direct email (`<120w` draft) |
| `T3_pattern_from_2plus` | `likely` | 9 | 8.2% | No | Direct email (`<120w` draft) |
| `T4_pattern_from_1` | `likely` | 17 | 15.5% | No | Fallback channel (`~60w` note) |
| `T5_prior_guess` | `catch_all_unverifiable` / `unknown` / `rejected` | 57 | 51.8% | No | Fallback channel (`~60w` note) |

- **Sure (`T1 + T2`)**: `27 / 110 (24.5%)`.
- **Microsoft 365**: Flagged `probe_unreliable`; SMTP rejections on M365 convert to `unknown` rather than `rejected`.

---

## 2. Calibration, Leave-One-Out Pattern Eval & Catch-All Observations
- **Positive Controls (non-catch-all domains only)**: Positive-control checks are evaluated **only** on domains where the random negative control rejected (`n = 2` non-catch-all domains with cached published official controls in the dataset; M365 rejected `0/1` known control, confirming M365 `probe_unreliable`). Catch-all domains accept all probes and are excluded from positive-control accuracy claims.
- **Negative Controls (Catch-All Rates by Provider)**: Observed random-probe acceptance by provider across `59` MX-tested domains:
  - Google Workspace (`54` domains): `40` catch-all accepted, `14` rejected (`non-catch-all`).
  - Microsoft 365 (`4` domains): `0` accepted, `3` rejected, `1` error.
  - Custom/Other (`1` domain): `0` accepted, `1` rejected.
  - **Single-network caveat**: Probes were executed from a single network only; an independent multi-network re-test was **not** performed. Possible causes include domain-level catch-all forwarding, provider anti-enumeration policies, or single-IP probe behavior; no single explanation is asserted as proven.
- **Leave-One-Out Pattern Evaluation (`/data/pattern-eval.json`)**: Across domains with `>= 2` published personal addresses (`cardboard.ai`, `superkalam.com`, `ziffyhomes.com`, `mayalabs.io`, `koshex.com`, `hiration.com`, `ramain.ai`), leave-one-out format prediction achieved **14 / 14 (100.0%, n = 14 across 7 domains)**. Dataset prior across all `38` published personal addresses is `first` (`38/38`).

---

## 3. Cost-per-1,000-Founders Model *(Assumptions — verify current prices)*
Applied **only to founders who are not T1/T2 (`83 / 110 = 75.5%`)**:
- **Independent Pipeline (`T1`–`T5`)**: **\$0 API cost** (`27/110` Sure; `9/110` `T3`; `17/110` `T4`; `57/110` `T5`).
- **Paid Verifier (~\$8.50 / 1k list price — verify current prices)**: **~\$6.41 / 1k blended** across the non-T1/T2 slice, **but third-party verifiers mostly return `accept-all` on catch-all domains (`40/59`), so paid verification does not resolve that subset**.
- **Third-Party Finder (~\$17.00 / 1k credits list price — verify current prices)**: **~\$12.83 / 1k blended** across non-T1/T2 founders (strictly cached via CLI `--finders --max-credits` and kept in a separate `thirdParty` baseline without overwriting independent tiers).
