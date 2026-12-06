/**
 * Email intelligence core logic (framework-agnostic, deterministic, testable).
 * NEVER sends emails. Read-only DNS + optional opt-in SMTP RCPT probe.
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

export const PROBE_UNRELIABLE_PROVIDERS = new Set(['Microsoft 365']);

/**
 * Reconcile DNS, public email counts, and SMTP probe into the 5-tier model:
 *   T1_published_official   (sure=true, outcome='confirmed')
 *   T2_handshake_accepted   (sure=true, outcome='handshake_accepted')
 *   T3_pattern_from_2plus   (sure=false, outcome='likely')
 *   T4_pattern_from_1       (sure=false, outcome='likely')
 *   T5_prior_guess          (sure=false, outcome='catch_all_unverifiable'|'rejected'|'unknown')
 */
export function classifyEmailResult(input) {
  const {
    hasMx,
    mxProvider = '',
    confirmedPublic = false,
    publicPatternHint = null,
    publicPersonalCount = 0,
    isCatchAll = null,
    smtpStatus = 'skipped_not_probed',
    unreliableProviders = PROBE_UNRELIABLE_PROVIDERS,
    priorFormat = 'first',
    publicSourceUrl = null,
  } = input;

  const probeUnreliable = unreliableProviders.has(mxProvider);
  const evidence = [];

  if (hasMx) evidence.push(`MX valid (${mxProvider || 'Unknown'})`);
  else evidence.push('No MX records found');

  if (!hasMx) {
    return {
      tier: 'T5_prior_guess',
      sure: false,
      outcome: 'unknown',
      evidenceLevel: 'guess',
      probeUnreliable,
      patternSource: `Dataset prior (${priorFormat})`,
      evidence,
      reason: 'Domain has no MX records; cannot receive mail.',
    };
  }

  // T1: named person's address directly published on an official page
  if (confirmedPublic) {
    evidence.push(`Published on official page${publicSourceUrl ? ` (${publicSourceUrl})` : ''}`);
    return {
      tier: 'T1_published_official',
      sure: true,
      outcome: 'confirmed',
      evidenceLevel: 'confirmed_public',
      probeUnreliable,
      patternSource: `Published directly on official page`,
      evidence,
      reason: 'Named founder address directly published on an official company page.',
    };
  }

  // T2: accepted by a NON-catch-all server (and provider is probe-reliable)
  if (smtpStatus === 'accepted' && isCatchAll === false && !probeUnreliable) {
    evidence.push('Negative control rejected (non-catch-all MX)');
    evidence.push('SMTP RCPT TO accepted (250)');
    return {
      tier: 'T2_handshake_accepted',
      sure: true,
      outcome: 'handshake_accepted',
      evidenceLevel: 'smtp_accepted_non_catchall',
      probeUnreliable,
      patternSource: 'Verified via non-catch-all SMTP RCPT handshake',
      evidence,
      reason: 'SMTP RCPT accepted on non-catch-all, probe-reliable MX server.',
    };
  }

  // T3: pattern learned from 2+ published personal addresses on the domain
  if (publicPatternHint && publicPatternHint !== 'generic' && publicPersonalCount >= 2) {
    evidence.push(`Pattern (${publicPatternHint}) observed across ${publicPersonalCount} published personal emails`);
    if (isCatchAll === true) evidence.push('Domain MX is catch-all');
    return {
      tier: 'T3_pattern_from_2plus',
      sure: false,
      outcome: 'likely',
      evidenceLevel: 'pattern_inferred',
      probeUnreliable,
      patternSource: `${publicPersonalCount} published personal addresses (${publicPatternHint})`,
      evidence,
      reason: `Domain pattern (${publicPatternHint}) inferred from ${publicPersonalCount} published official addresses.`,
    };
  }

  // T4: pattern learned from 1 published personal address on the domain
  if (publicPatternHint && publicPatternHint !== 'generic' && publicPersonalCount === 1) {
    evidence.push(`Pattern (${publicPatternHint}) observed from 1 published personal email`);
    if (isCatchAll === true) evidence.push('Domain MX is catch-all');
    return {
      tier: 'T4_pattern_from_1',
      sure: false,
      outcome: 'likely',
      evidenceLevel: 'pattern_inferred',
      probeUnreliable,
      patternSource: `1 published personal address (${publicPatternHint})`,
      evidence,
      reason: `Domain pattern (${publicPatternHint}) inferred from 1 published address; fallback channel recommended.`,
    };
  }

  // T5: prior guess (catch-all, rejected, probe-unreliable, or unprobed)
  if (probeUnreliable && smtpStatus === 'rejected') {
    evidence.push(`${mxProvider} rejects unauthenticated RCPT probes (probe-unreliable)`);
    return {
      tier: 'T5_prior_guess',
      sure: false,
      outcome: 'unknown',
      evidenceLevel: 'guess',
      probeUnreliable: true,
      patternSource: `Dataset prior (${priorFormat})`,
      evidence,
      reason: `${mxProvider} MX rejects unauthenticated SMTP RCPT probes; treated as probe-unreliable.`,
    };
  }

  if (isCatchAll === true || smtpStatus === 'skipped_catch_all') {
    evidence.push('Negative control accepted (catch-all MX)');
    return {
      tier: 'T5_prior_guess',
      sure: false,
      outcome: 'catch_all_unverifiable',
      evidenceLevel: 'guess',
      probeUnreliable,
      patternSource: `Dataset prior (${priorFormat})`,
      evidence,
      reason: 'Domain MX accepts random probes (catch-all); individual mailbox unverifiable via SMTP.',
    };
  }

  if (smtpStatus === 'rejected') {
    evidence.push('Top candidate patterns rejected by non-catch-all MX');
    return {
      tier: 'T5_prior_guess',
      sure: false,
      outcome: 'rejected',
      evidenceLevel: 'guess',
      probeUnreliable,
      patternSource: `Dataset prior (${priorFormat})`,
      evidence,
      reason: 'SMTP RCPT rejected top candidate patterns on non-catch-all server.',
    };
  }

  if (smtpStatus === 'greylisted_aborted') {
    evidence.push('4xx / greylisting aborted politely');
  } else if (smtpStatus === 'skipped_port_blocked') {
    evidence.push('Outbound port 25 blocked');
  } else if (smtpStatus === 'skipped_not_probed') {
    evidence.push('Live SMTP probe disabled (use --probe to test)');
  }

  return {
    tier: 'T5_prior_guess',
    sure: false,
    outcome: 'unknown',
    evidenceLevel: 'guess',
    probeUnreliable,
    patternSource: `Dataset prior (${priorFormat})`,
    evidence,
    reason: 'MX valid; no published personal email or SMTP confirmation.',
  };
}
