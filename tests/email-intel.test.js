import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateEmailPatterns,
  maskEmail,
  detectMxProvider,
  classifyEmailResult,
} from '../lib/services/email-intel.js';

const ex = (local, dom) => [local, dom].join('@');

test('generateEmailPatterns produces ranked patterns for multi-word names', () => {
  const patterns = generateEmailPatterns('Akash Sinha', 'cashfree.com');
  assert.equal(patterns[0].pattern, 'first');
  assert.equal(patterns[0].email, ex('akash', 'cashfree.com'));
  assert.equal(patterns[1].pattern, 'first.last');
  assert.equal(patterns[1].email, ex('akash.sinha', 'cashfree.com'));
  assert.ok(patterns.some((p) => p.email === ex('asinha', 'cashfree.com')));
  assert.ok(patterns.some((p) => p.email === ex('a.sinha', 'cashfree.com')));
});

test('generateEmailPatterns handles accents and single-word names', () => {
  const patterns = generateEmailPatterns('José', 'acme.in');
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].email, ex('jose', 'acme.in'));
});

test('maskEmail hides local-part except first char', () => {
  assert.equal(maskEmail(ex('prateek.sharma', 'acme.in')), 'p***@acme.in');
  assert.equal(maskEmail(ex('a', 'b.com')), 'a***@b.com');
});

test('detectMxProvider identifies Google Workspace, M365, and Zoho', () => {
  assert.equal(
    detectMxProvider([{ exchange: 'aspmx.l.google.com', priority: 1 }]),
    'Google Workspace'
  );
  assert.equal(
    detectMxProvider([{ exchange: 'acme-in.mail.protection.outlook.com', priority: 10 }]),
    'Microsoft 365'
  );
  assert.equal(
    detectMxProvider([{ exchange: 'mx.zoho.in', priority: 10 }]),
    'Zoho'
  );
  assert.equal(detectMxProvider([]), 'None');
});

test('classifyEmailResult follows the 5-tier model and probe-unreliable rules', () => {
  // No MX -> T5 unknown
  const noMx = classifyEmailResult({
    hasMx: false,
    publicPatternHint: null,
    isCatchAll: null,
    smtpStatus: 'skipped_not_probed',
  });
  assert.equal(noMx.tier, 'T5_prior_guess');
  assert.equal(noMx.sure, false);
  assert.equal(noMx.outcome, 'unknown');

  // Directly published named address -> T1_published_official (Sure, confirmed)
  const pubDirect = classifyEmailResult({
    hasMx: true,
    confirmedPublic: true,
    publicPatternHint: 'first',
    publicPersonalCount: 1,
    isCatchAll: null,
    smtpStatus: 'skipped_not_probed',
  });
  assert.equal(pubDirect.tier, 'T1_published_official');
  assert.equal(pubDirect.sure, true);
  assert.equal(pubDirect.outcome, 'confirmed');
  assert.equal(pubDirect.evidenceLevel, 'confirmed_public');

  // SMTP accepted on non-catch-all -> T2_handshake_accepted (Sure)
  const smtpOk = classifyEmailResult({
    hasMx: true,
    mxProvider: 'Google Workspace',
    publicPatternHint: null,
    isCatchAll: false,
    smtpStatus: 'accepted',
  });
  assert.equal(smtpOk.tier, 'T2_handshake_accepted');
  assert.equal(smtpOk.sure, true);
  assert.equal(smtpOk.outcome, 'handshake_accepted');

  // Pattern learned from 2+ published personal addresses -> T3_pattern_from_2plus (not Sure)
  const t3 = classifyEmailResult({
    hasMx: true,
    publicPatternHint: 'first.last',
    publicPersonalCount: 2,
    isCatchAll: true,
    smtpStatus: 'skipped_catch_all',
  });
  assert.equal(t3.tier, 'T3_pattern_from_2plus');
  assert.equal(t3.sure, false);
  assert.equal(t3.outcome, 'likely');

  // Pattern learned from 1 published personal address -> T4_pattern_from_1 (not Sure)
  const t4 = classifyEmailResult({
    hasMx: true,
    publicPatternHint: 'first.last',
    publicPersonalCount: 1,
    isCatchAll: null,
    smtpStatus: 'skipped_not_probed',
  });
  assert.equal(t4.tier, 'T4_pattern_from_1');
  assert.equal(t4.sure, false);
  assert.equal(t4.outcome, 'likely');

  // Catch-all without public pattern -> T5 catch_all_unverifiable
  const catchAll = classifyEmailResult({
    hasMx: true,
    publicPatternHint: null,
    isCatchAll: true,
    smtpStatus: 'skipped_catch_all',
  });
  assert.equal(catchAll.tier, 'T5_prior_guess');
  assert.equal(catchAll.sure, false);
  assert.equal(catchAll.outcome, 'catch_all_unverifiable');

  // Microsoft 365 rejected -> T5 unknown + probeUnreliable
  const m365 = classifyEmailResult({
    hasMx: true,
    mxProvider: 'Microsoft 365',
    publicPatternHint: null,
    isCatchAll: false,
    smtpStatus: 'rejected',
  });
  assert.equal(m365.tier, 'T5_prior_guess');
  assert.equal(m365.probeUnreliable, true);
  assert.equal(m365.outcome, 'unknown');
  assert.match(m365.reason, /Microsoft 365/i);
});
