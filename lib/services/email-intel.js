/**
 * Email intelligence core logic (framework-agnostic, deterministic, testable).
 * NEVER sends emails. Read-only DNS + optional polite SMTP RCPT probe.
 */

/**
 * Normalize a name token to ASCII lowercase alphanumeric.
 * @param {string} str
 * @returns {string}
 */
export function cleanToken(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Generate ranked candidate email local-part patterns for a founder.
 * @param {string} fullName
 * @param {string} domain
 * @returns {Array<{ pattern: string, localPart: string, email: string }>}
 */
export function generateEmailPatterns(fullName, domain) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .map(cleanToken)
    .filter(Boolean);

  if (parts.length === 0 || !domain) return [];

  const first = parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const f = first[0] || '';
  const l = last ? last[0] : '';

  const raw = [];
  raw.push({ pattern: 'first', localPart: first });
  if (last) {
    raw.push({ pattern: 'first.last', localPart: `${first}.${last}` });
    raw.push({ pattern: 'flast', localPart: `${f}${last}` });
    raw.push({ pattern: 'f.last', localPart: `${f}.${last}` });
    raw.push({ pattern: 'firstl', localPart: `${first}${l}` });
    raw.push({ pattern: 'first_last', localPart: `${first}_${last}` });
    raw.push({ pattern: 'last', localPart: last });
  }

  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (!item.localPart || seen.has(item.localPart)) continue;
    seen.add(item.localPart);
    out.push({
      pattern: item.pattern,
      localPart: item.localPart,
      email: `${item.localPart}@${domain.toLowerCase()}`,
    });
  }
  return out;
}

/**
 * Mask an email address so raw PII is never exposed in public files or UI.
 * Example: "prateek.sharma@acme.in" -> "p***@acme.in"
 * @param {string} email
 * @returns {string}
 */
export function maskEmail(email) {
  const [local, domain] = String(email || '').toLowerCase().split('@');
  if (!local || !domain) return 'unknown';
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Classify email provider from MX exchange hostnames.
 * @param {Array<{ exchange: string, priority: number }>} mxRecords
 * @returns {'Google Workspace'|'Microsoft 365'|'Zoho'|'Amazon SES'|'Proton'|'Custom/Other'|'None'}
 */
export function detectMxProvider(mxRecords = []) {
  if (!mxRecords || mxRecords.length === 0) return 'None';
  const joined = mxRecords.map((m) => String(m.exchange || '').toLowerCase()).join(' ');
  if (/google\.com|googlemail\.com|aspmx\.l\.google/.test(joined)) return 'Google Workspace';
  if (/outlook\.com|protection\.outlook\.com|mail\.protection/.test(joined)) return 'Microsoft 365';
  if (/zoho\.com|zoho\.in/.test(joined)) return 'Zoho';
  if (/amazonses\.com/.test(joined)) return 'Amazon SES';
  if (/protonmail\.ch|proton\.me/.test(joined)) return 'Proton';
  return 'Custom/Other';
}

/**
 * Determine final evidenceLevel and outcome from DNS, public email hints, and SMTP probe.
 * Evidence ladder:
 *   confirmed_public > pattern_inferred > smtp_accepted_non_catchall > api_verified > guess
 * Outcome labels:
 *   confirmed (ONLY confirmed_public) | likely | handshake_accepted | catch_all_unverifiable | rejected | unknown
 *
 * @param {Object} input
 * @param {boolean} input.hasMx
 * @param {string} [input.mxProvider]
 * @param {boolean} [input.confirmedPublic]
 * @param {string|null} input.publicPatternHint
 * @param {boolean|null} input.isCatchAll
 * @param {'accepted'|'rejected'|'skipped_port_blocked'|'skipped_catch_all'|'greylisted_aborted'|'error'} input.smtpStatus
 * @param {boolean} [input.apiVerified]
 * @returns {{ evidenceLevel: string, outcome: string, reason: string }}
 */
export function classifyEmailResult(input) {
  const {
    hasMx,
    mxProvider = '',
    confirmedPublic = false,
    publicPatternHint,
    isCatchAll,
    smtpStatus,
    apiVerified = false,
  } = input;

  if (!hasMx) {
    return {
      evidenceLevel: 'guess',
      outcome: 'unknown',
      reason: 'Domain has no MX records; cannot receive mail.',
    };
  }

  if (confirmedPublic) {
    return {
      evidenceLevel: 'confirmed_public',
      outcome: 'confirmed',
      reason: 'Founder/team address directly published on an official company page.',
    };
  }

  if (publicPatternHint && publicPatternHint !== 'generic') {
    return {
      evidenceLevel: 'pattern_inferred',
      outcome: 'likely',
      reason: `Domain pattern (${publicPatternHint}) observed on official public page.`,
    };
  }

  if (smtpStatus === 'accepted' && isCatchAll === false) {
    return {
      evidenceLevel: 'smtp_accepted_non_catchall',
      outcome: 'handshake_accepted',
      reason: 'SMTP RCPT accepted on non-catch-all MX server.',
    };
  }

  if (isCatchAll === true || smtpStatus === 'skipped_catch_all') {
    return {
      evidenceLevel: 'guess',
      outcome: 'catch_all_unverifiable',
      reason: 'Domain MX accepts all addresses (catch-all); individual mailbox cannot be verified via SMTP.',
    };
  }

  if (smtpStatus === 'rejected') {
    if (mxProvider === 'Microsoft 365') {
      return {
        evidenceLevel: 'guess',
        outcome: 'unknown',
        reason: 'Microsoft 365 MX rejects unauthenticated SMTP RCPT probes; treated as probe-unreliable.',
      };
    }
    return {
      evidenceLevel: 'guess',
      outcome: 'rejected',
      reason: 'SMTP RCPT rejected candidate pattern on non-catch-all server.',
    };
  }

  if (apiVerified) {
    return {
      evidenceLevel: 'api_verified',
      outcome: 'likely',
      reason: 'Verified via optional external verification API.',
    };
  }

  if (smtpStatus === 'skipped_port_blocked') {
    return {
      evidenceLevel: 'guess',
      outcome: 'unknown',
      reason: 'Outbound port 25 blocked in this environment; MX is valid, pattern unverified.',
    };
  }

  if (smtpStatus === 'greylisted_aborted') {
    return {
      evidenceLevel: 'guess',
      outcome: 'unknown',
      reason: 'MX server returned 4xx/greylisting; probe aborted politely.',
    };
  }

  return {
    evidenceLevel: 'guess',
    outcome: 'unknown',
    reason: 'MX valid; no public employee email or SMTP confirmation available.',
  };
}
