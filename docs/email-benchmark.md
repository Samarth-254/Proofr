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
| `unknown` | 10 | 9.1% | `guess` | MX returned 4xx/greylisting, timed out, or uses Microsoft 365 (probe-unreliable) |
| `rejected` | 1 | 0.9% | `guess` | Top 3 candidate patterns rejected (`550`) on a non-catch-all, probe-reliable MX server |
| `confirmed` | 1 | 0.9% | `confirmed_public` | Exact founder address directly published on an official company page |

**Counts by Evidence Type**:
- `confirmed_public`: **1**
- `pattern_inferred`: **19**
- `smtp_accepted_non_catchall`: **22**
- `guess`: **68** (57 catch-all + 10 unknown + 1 rejected)

---

## 2. Probe Calibration (Non-Catch-All Positive Controls & Negative Controls)
- **Positive Controls on Non-Catch-All Domains** (published official addresses on domains where the random negative control was rejected):
  - **10 / 11 (90.9%)** accepted via `RCPT TO`:
    - Google Workspace: **10 / 10 (100.0%)** accepted
    - Microsoft 365: **0 / 1 (0.0%)** accepted (`karboncard.com` rejected unauthenticated `RCPT TO`, so Microsoft 365 is treated as **probe-unreliable** and any M365 `rejected` result is mapped to `unknown`).
- **Negative Controls** (59 random nonexistent local-parts across 59 MX-active domains):
  - **18 / 59** rejected (`non-catch-all`), **40 / 59** accepted (`catch-all`), **1 / 59** greylisted/error:
    - Google Workspace (54 domains): **40 accepted random probe (74.1%)**, **14 rejected (25.9%)**
    - Microsoft 365 (4 domains): **0 accepted (0.0%)**, **3 rejected**, **1 greylisted/error**
    - Custom/Other (1 domain): **0 accepted (0.0%)**, **1 rejected**
- **10-Domain Catch-All Re-test**:
  - Re-tested 10 Google Workspace catch-all domains (`ramain.ai`, `ressl.ai`, `algotest.in`, `hiration.com`, `drdroid.io`, `peoplebox.ai`, `yenmo.in`, `coupl.money`, `bolna.ai`, `rowboatlabs.com`) using a different `MAIL FROM` (`probe-retest@example.org`) on the **same network** (a second outbound network was not available in this environment): **10 / 10 returned `accepted_250` (0 changed)**.

## 3. What the Data Shows on the ~51.8% Catch-All Rate
- Every domain that accepted our random probe in this sample (`40 / 40`) used Google Workspace (`40 / 54` Workspace domains, vs `0 / 5` on Microsoft 365 and Custom/Other).
- Possible causes (not mutually exclusive, and not asserted as a single cause without multi-network testing):
  1. **Domain-level catch-all routing** enabled by startup admins in Google Workspace (common for small teams so mistyped customer/inbound mail is not dropped).
  2. **Google MX anti-enumeration / deferred-reject behavior** where certain Workspace configurations accept `RCPT TO` at the edge and bounce later rather than rejecting at SMTP handshake time.
  3. **Sender-IP / `MAIL FROM` reputation effects** on unauthenticated port 25 probes from a single residential/cloud IP.
- Footnote labels all such domains `catch_all_unverifiable` rather than claiming verification.

---

## 4. Cost-per-1,000-Founders Model *(Assumptions — verify current prices)*
| Approach | Estimated Cost / 1,000 Founders | Coverage & Trade-offs |
|---|---:|---|
| **Footnote In-House Pipeline** | **\$0** direct API cost | 38.2% resolved (`confirmed` + `likely` + `handshake_accepted`); 51.8% catch-all |
| **Third-Party Verification API** | **~\$6 – \$13 / 1,000 checks** *(verify current prices)* | Testing 3 patterns costs **~\$18 – \$39 / 1,000 founders**; still cannot bypass catch-all MX |
| **Third-Party Finder Credits** | **~\$17+ / 1,000 credits** *(verify current prices)* | Higher match rate on catch-all domains via historical signals |
| **Hybrid Recommendation** | **~\$4 – \$9 / 1,000 founders** | Run Footnote's \$0 pipeline first; spend paid credits only on `catch_all_unverifiable` / `unknown` |
