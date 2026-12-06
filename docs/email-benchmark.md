# Email Intelligence Benchmark — Footnote Phase A.5

**Run timestamp**: `2026-12-06T11:55:50Z`  
**Runtime**: `42,684 ms` (~42.7s)  
**Scope**: 110 founders across 60 unique Indian startup domains  
**Outbound Port 25 Reachable**: `true` (polite read-only `EHLO` -> `MAIL FROM` -> catch-all `RCPT TO` -> up to 3 pattern `RCPT TO` probes -> `QUIT`; zero `DATA` commands sent)

---

## 1. Outcome Mix & Evidence Ladder (110 Founders)
| Outcome | Count | Share | Evidence Type | Meaning |
|---|---:|---:|---|---|
| `catch_all_unverifiable` | 57 | 51.8% | `guess` | MX accepts random non-existent addresses; individual mailbox cannot be verified via SMTP |
| `handshake_accepted` | 22 | 20.0% | `smtp_accepted_non_catchall` | SMTP `RCPT TO` accepted (`250`) on a non-catch-all MX server |
| `likely` | 19 | 17.3% | `pattern_inferred` | Non-generic employee email pattern observed on an official public page |
| `unknown` | 7 | 6.4% | `guess` | MX returned 4xx/greylisting or connection timed out; aborted politely |
| `rejected` | 4 | 3.6% | `guess` | Top 3 candidate patterns rejected (`550`) on a non-catch-all MX server |
| `confirmed` | 1 | 0.9% | `confirmed_public` | Exact founder address directly published on an official company page |

**Counts by Evidence Type**:
- `confirmed_public`: **1**
- `pattern_inferred`: **19**
- `smtp_accepted_non_catchall`: **22**
- `guess`: **68** (57 catch-all + 7 unknown + 4 rejected)

---

## 2. Probe Calibration (Positive & Negative Controls)
- **Positive Controls** (30 published addresses extracted from official company pages):
  - **28 / 30 (93.3%)** accepted via `RCPT TO`:
    - Google Workspace: **28 / 28 (100.0%)** accepted
    - Microsoft 365: **0 / 2 (0.0%)** accepted (both rejected `550` on unauthenticated probe)
- **Negative Controls** (59 random nonexistent local-parts across 59 MX-active domains):
  - **18 / 59** rejected (`non-catch-all`), **40 / 59** accepted (`catch-all`), **1 / 59** greylisted/error:
    - Google Workspace (54 domains): **40 catch-all (74.1%)**, **14 non-catch-all (25.9%)**
    - Microsoft 365 (4 domains): **0 catch-all (0.0%)**, **3 non-catch-all**, **1 greylisted/error**
    - Custom/Other (1 domain): **0 catch-all (0.0%)**, **1 non-catch-all**

## 3. Data-Backed Explanation of the ~50% Catch-All Rate
1. **100% of catch-all domains (40/40) are on Google Workspace**, where **74.1% (40/54)** of the sampled Indian startups have catch-all routing enabled, compared to **0% (0/5)** on Microsoft 365 and Custom/Other.
2. Because Google Workspace powers 90% of the domains in this dataset, its 74.1% catch-all rate directly produces the overall **51.8% (`57/110`)** `catch_all_unverifiable` founder rate.
3. On non-catch-all Google Workspace domains (14 domains), positive controls passed 100% and negative controls were rejected 100%, confirming the probe accurately distinguishes real vs nonexistent mailboxes whenever catch-all is disabled.

---

## 4. Cost-per-1,000-Founders Model *(Assumptions — verify current prices)*
| Approach | Estimated Cost / 1,000 Founders | Coverage & Trade-offs |
|---|---:|---|
| **Footnote In-House Pipeline** | **\$0** direct API cost | 38.2% resolved (`confirmed` + `likely` + `handshake_accepted`); 51.8% catch-all |
| **Third-Party Verification API** | **~\$6 – \$13 / 1,000 checks** *(verify current prices)* | Testing 3 patterns costs **~\$18 – \$39 / 1,000 founders**; still cannot bypass catch-all MX |
| **Third-Party Finder Credits** | **~\$17+ / 1,000 credits** *(verify current prices)* | Higher match rate on catch-all domains via historical signals |
| **Hybrid Recommendation** | **~\$4 – \$9 / 1,000 founders** | Run Footnote's \$0 pipeline first; spend paid credits only on `catch_all_unverifiable` / `unknown` |
