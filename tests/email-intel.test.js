import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateEmailPatterns,
  maskEmail,
  detectMxProvider,
  classifyEmailResult,
} from '../lib/services/email-intel.js';

test('generateEmailPatterns produces ranked patterns for multi-word names', () => {
  const patterns = generateEmailPatterns('Akash Sinha', 'cashfree.com');
  assert.equal(patterns[0].pattern, 'first');
  assert.equal(patterns[0].email, 'akash@cashfree.com');
  assert.equal(patterns[1].pattern, 'first.last');
  assert.equal(patterns[1].email, 'akash.sinha@cashfree.com');
  assert.ok(patterns.some((p) => p.email === 'asinha@cashfree.com'));
  assert.ok(patterns.some((p) => p.email === 'a.sinha@cashfree.com'));
});

test('generateEmailPatterns handles accents and single-word names', () => {
  const patterns = generateEmailPatterns('José', 'acme.in');
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].email, 'jose@acme.in');
});

test('maskEmail hides local-part except first char', () => {
  assert.equal(maskEmail('prateek.sharma@acme.in'), 'p***@acme.in');
  assert.equal(maskEmail('a@b.com'), 'a***@b.com');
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

test('classifyEmailResult follows the evidence ladder and outcome rules', () => {
  // No MX -> unknown
  const noMx = classifyEmailResult({
    hasMx: false,
    publicPatternHint: null,
    isCatchAll: null,
    smtpStatus: 'skipped_port_blocked',
  });
  assert.equal(noMx.outcome, 'unknown');
  assert.equal(noMx.evidenceLevel, 'guess');

  // Directly published address -> confirmed_public + confirmed
  const pubDirect = classifyEmailResult({
    hasMx: true,
    confirmedPublic: true,
    publicPatternHint: 'first',
    isCatchAll: null,
    smtpStatus: 'skipped_port_blocked',
  });
  assert.equal(pubDirect.outcome, 'confirmed');
  assert.equal(pubDirect.evidenceLevel, 'confirmed_public');

  // Public employee email pattern -> pattern_inferred + likely
  const pub = classifyEmailResult({
    hasMx: true,
    publicPatternHint: 'first.last',
    isCatchAll: null,
    smtpStatus: 'skipped_port_blocked',
  });
  assert.equal(pub.outcome, 'likely');
  assert.equal(pub.evidenceLevel, 'pattern_inferred');

  // SMTP accepted on non-catch-all -> handshake_accepted
  const smtpOk = classifyEmailResult({
    hasMx: true,
    publicPatternHint: null,
    isCatchAll: false,
    smtpStatus: 'accepted',
  });
  assert.equal(smtpOk.outcome, 'handshake_accepted');
  assert.equal(smtpOk.evidenceLevel, 'smtp_accepted_non_catchall');

  // Catch-all -> catch_all_unverifiable
  const catchAll = classifyEmailResult({
    hasMx: true,
    publicPatternHint: null,
    isCatchAll: true,
    smtpStatus: 'skipped_catch_all',
  });
  assert.equal(catchAll.outcome, 'catch_all_unverifiable');

  // Port 25 blocked -> unknown with explicit reason
  const blocked = classifyEmailResult({
    hasMx: true,
    publicPatternHint: null,
    isCatchAll: null,
    smtpStatus: 'skipped_port_blocked',
  });
  assert.equal(blocked.outcome, 'unknown');
  assert.match(blocked.reason, /port 25/i);

  // Microsoft 365 rejected -> unknown (probe-unreliable)
  const m365 = classifyEmailResult({
    hasMx: true,
    mxProvider: 'Microsoft 365',
    publicPatternHint: null,
    isCatchAll: false,
    smtpStatus: 'rejected',
  });
  assert.equal(m365.outcome, 'unknown');
  assert.match(m365.reason, /Microsoft 365/i);
});
