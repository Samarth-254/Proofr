import test from 'node:test';
import assert from 'node:assert/strict';
import { composeDraft, lintDraft, stripFootnotes } from '../lib/services/composer.js';
import { sendTestEmail } from '../lib/services/brevo.js';

const PROFILE = {
  name: 'Aarav Mehta',
  college: 'NSUT Delhi',
  skills: ['TypeScript', 'Python'],
  lookingForRole: 'SWE Intern',
  signature: 'Best,\nAarav',
  spikes: [{ text: 'Reduced webhook latency by 34% at Razorpay (2025).', pinned: true }],
};

const STARTUP = {
  id: 'bolna-ai',
  name: 'Bolna AI',
  sector: 'AI',
  whatTheyBuild: { text: 'Voice AI infrastructure for India', sourceUrl: 'https://bolna.ai', confidence: 'high' },
  stackSignals: [{ text: 'Hires for Python', sourceUrl: 'https://bolna.ai/jobs', confidence: 'high' }],
  entryLevelFriendly: { flag: false },
  discoveredFrom: 'https://bolna.ai',
};

const FOUNDER = {
  id: 'bolna-ai-prateek',
  name: 'Prateek Sachan',
  education: [],
  pastCompanies: [{ text: 'Zomato', sourceUrl: 'https://bolna.ai', confidence: 'high' }],
  publicHooks: [{ title: 'Bolna Voice API v2', sourceUrl: 'https://bolna.ai/blog', publishedAt: '2026-02-01', kind: 'launch' }],
};

test('composeDraft generates under 120 words with valid footnotes and passes linter', () => {
  const draft = composeDraft({ profile: PROFILE, startup: STARTUP, founder: FOUNDER, tone: 'crisp' });
  assert.ok(draft.footnotes.length >= 1);
  assert.ok(draft.body.includes('[1]'));
  const lint = lintDraft(draft);
  assert.equal(lint.ok, true);
  assert.ok(lint.wordCount <= 120);
  assert.equal(stripFootnotes(draft.body).includes('[1]'), false);
});

test('sendTestEmail falls back to dry-run when Brevo env is missing and strips footnotes', async () => {
  const prevKey = process.env.BREVO_API_KEY;
  delete process.env.BREVO_API_KEY;
  const res = await sendTestEmail({
    subject: 'Quick note',
    body: 'Hi Prateek, saw your launch [1].\n\nOpen to a chat?',
  });
  assert.equal(res.mode, 'dry-run');
  assert.equal(res.subject, '[Footnote test] Quick note');
  assert.equal(res.body.includes('[1]'), false);
  if (prevKey) process.env.BREVO_API_KEY = prevKey;
});

test('sendTestEmail enforces server-side TEST_RECIPIENT_EMAIL and cannot be overridden', async () => {
  process.env.BREVO_API_KEY = 'fake-key';
  process.env.BREVO_SENDER_EMAIL = 'sender@example.com';
  process.env.TEST_RECIPIENT_EMAIL = 'owner@example.com';

  let capturedBody = null;
  const mockFetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ messageId: 'msg-999' }) };
  };

  // Even if caller passes extra fields, recipient is strictly TEST_RECIPIENT_EMAIL
  const res = await sendTestEmail({
    subject: 'Hello',
    body: 'Hi there [1].',
    to: 'founder@evil.com',
    recipient: 'founder@evil.com',
    fetchImpl: mockFetch,
  });

  assert.equal(res.mode, 'brevo');
  assert.equal(res.messageId, 'msg-999');
  assert.deepEqual(capturedBody.to, [{ email: 'owner@example.com' }]);
  assert.equal(capturedBody.headers['X-Footnote-Test'], 'true');

  delete process.env.BREVO_API_KEY;
  delete process.env.BREVO_SENDER_EMAIL;
  delete process.env.TEST_RECIPIENT_EMAIL;
});

test('composeDraft falls back to pastCompanies/education/hiring when no dated hook exists', () => {
  const founderNoHook = {
    id: 'f-no-hook',
    name: 'Riya Sen',
    education: [{ text: 'IIT Delhi', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
    pastCompanies: [{ text: 'Flipkart', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
    publicHooks: [],
  };
  const draft = composeDraft({
    profile: PROFILE,
    startup: STARTUP,
    founder: founderNoHook,
    tone: 'crisp',
  });
  assert.equal(Boolean(draft.insufficientFacts), false);
  assert.ok(draft.body.includes('Flipkart'));
  assert.ok(draft.footnotes.length >= 1);
  assert.equal(lintDraft(draft).ok, true);
});

test('composeDraft returns insufficientFacts when no verified facts exist (never invents)', () => {
  const emptyStartup = {
    id: 'empty-co',
    name: 'Empty Co',
    sector: 'AI',
    stackSignals: [],
    entryLevelFriendly: { flag: false },
  };
  const emptyFounder = {
    id: 'empty-f',
    name: 'Unknown Founder',
    education: [],
    pastCompanies: [],
    publicHooks: [],
  };
  const draft = composeDraft({
    profile: PROFILE,
    startup: emptyStartup,
    founder: emptyFounder,
    tone: 'crisp',
  });
  assert.equal(draft.insufficientFacts, true);
  assert.equal(draft.footnotes.length, 0);
  assert.equal(draft.body, '');
});
