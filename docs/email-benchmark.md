# Email Intelligence Benchmark — Footnote Phase A

**Run timestamp**: `2026-12-06T11:38:38.444Z`  
**Runtime**: `53,144 ms` (~53.1s)  
**Scope**: 158 founders across 80 unique Indian startup domains  
**Outbound Port 25 Reachable**: `true` (polite read-only `EHLO` -> `MAIL FROM` -> catch-all `RCPT TO` -> up to 3 pattern `RCPT TO` probes -> `QUIT`; zero `DATA` commands sent)

---

## 1. DNS & Mail Provider Hygiene
- **Domains with valid MX**: 80 / 80 (100%)
- **Domains with SPF (`v=spf1`)**: 73 / 80 (91.3%)
- **Domains with DMARC (`v=DMARC1`)**: 70 / 80 (87.5%)
- **MX Provider Breakdown**:
  - Google Workspace: 75 (93.8%)
  - Custom / Other: 3 (3.8%)
  - Microsoft 365: 2 (2.5%)

---

## 2. Outcome Mix (158 Founders)
| Outcome | Count | Share | Meaning |
|---|---:|---:|---|
| `catch_all_unverifiable` | 79 | 50.0% | MX accepts random non-existent addresses; individual mailbox cannot be verified via SMTP |
| `confirmed` | 39 | 24.7% | SMTP `RCPT TO` accepted (`250`) on a non-catch-all MX server |
| `likely` | 29 | 18.4% | Non-generic employee email pattern observed on an official public company page |
| `rejected` | 6 | 3.8% | Top 3 candidate patterns rejected (`550`) on a non-catch-all MX server (e.g. founder uses alias/personal/different pattern) |
| `unknown` | 5 | 3.2% | MX returned 4xx/greylisting or connection timed out; aborted politely |

## 3. Evidence Ladder Breakdown
- `smtp_accepted_non_catchall`: **39** (24.7%)
- `pattern_inferred`: **29** (18.4%)
- `guess`: **90** (57.0% — includes 79 catch-all domains + 6 rejected + 5 unknown/greylisted)

---

## 4. Honest Limitations & Failure Modes
1. **Catch-all dominance (50.0%)**: Half of the Indian startup domains (largely Google Workspace with catch-all routing enabled) accept any `RCPT TO` address. Footnote explicitly labels these `catch_all_unverifiable` rather than falsely claiming verification.
2. **Greylisting / 4xx aborts (3.2%)**: 5 founders hit temporary 4xx or socket timeouts; our probe aborts immediately and marks them `unknown`.
3. **Top-3 pattern cap (3.8% rejected)**: To stay polite and avoid triggering rate-limits, we test at most 3 ranked patterns per founder. 6 founders were `rejected` within those top 3 patterns (likely using middle initials, nicknames, or founder-specific aliases).
4. **Cloud/serverless port 25**: In serverless production (e.g. Vercel), outbound port 25 is typically blocked; live runtime checks gracefully fall back to DNS-only (`MX`/`SPF`/`DMARC`) + public pattern hints.

---

## 5. Cost-per-1,000-Founders Model *(Assumptions — verify current prices)*

| Approach | Estimated Cost / 1,000 Founders | Coverage & Trade-offs |
|---|---:|---|
| **Footnote In-House Pipeline** (Public crawl + `node:dns` + polite SMTP RCPT where port 25 open) | **\$0** direct API cost (compute/egress negligible on a single small VPS ~$5/mo) | 43.0% confirmed/likely (`confirmed` + `likely`); 50.0% catch-all; requires non-blocked port 25 for SMTP step |
| **Third-Party Email Verification API** *(e.g. ZeroBounce / NeverBounce list-price tier)* | **~\$6 – \$13 / 1,000 checks** *(verify current prices)* | Checks 1 pattern per credit; if testing 3 patterns per founder on non-public domains, effective cost rises to **~\$18 – \$39 / 1,000 founders**; still cannot bypass catch-all MX servers |
| **Third-Party Email Finder Credits** *(e.g. Hunter / Apollo / Prospeo list-price tier)* | **~\$17+ / 1,000 credits** *(verify current prices)* | Higher match rate on catch-all domains via historical/crowdsourced signals, but higher per-founder cost and vendor lock-in |
| **Hybrid Recommendation (Scale-Up)** | **~\$4 – \$9 / 1,000 founders** | Run Footnote's \$0 in-house DNS + public pattern + SMTP check first (resolves ~43% free); only spend paid finder/verifier credits on the remaining `catch_all_unverifiable` / `unknown` founders |
