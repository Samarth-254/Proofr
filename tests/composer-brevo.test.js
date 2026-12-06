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
  publicHooks: [{ title: 'Bolna Voice API v2', summary: 'Launched Voice API v2', sourceUrl: 'https://bolna.ai/blog', publishedAt: '2026-02-01', kind: 'launch' }],
};

test('composeDraft generates under 120 words with valid footnotes and passes linter for T1-T3', async () => {
  const draft = await composeDraft({
    profile: PROFILE,
    startup: STARTUP,
    founder: FOUNDER,
    emailEvidence: {
      tier: 'T2_handshake_accepted',
      sure: true,
      outcome: 'handshake_accepted',
      maskedEmail: 'p***@bolna.ai',
    },
    tone: 'crisp',
    geminiApiKey: '',
  });
  assert.equal(draft.channelMode, 'direct_email');
  assert.ok(draft.footnotes.length >= 1);
  assert.ok(draft.body.includes('[1]'));
  const lint = lintDraft(draft);
  assert.equal(lint.ok, true);
  assert.ok(lint.wordCount <= 120);
  assert.equal(stripFootnotes(draft.body).includes('[1]'), false);
});

test('composeDraft routes T4/T5/unknown to ~60-word fallback channel via router gating', async () => {
  const draft = await composeDraft({
    profile: PROFILE,
    startup: { ...STARTUP, domain: 'bolna.ai', website: 'https://bolna.ai' },
    founder: {
      ...FOUNDER,
      contactChannels: { officialContactUrl: 'https://bolna.ai', careersUrl: 'https://bolna.ai/careers' },
    },
    emailEvidence: {
      tier: 'T5_prior_guess',
      sure: false,
      outcome: 'catch_all_unverifiable',
      maskedEmail: 'p***@bolna.ai',
    },
    roleChannels: [
      { domain: 'bolna.ai', maskedEmail: 'careers (role)', type: 'role', sourceUrl: 'https://bolna.ai/careers' },
    ],
    tone: 'crisp',
    geminiApiKey: '',
  });
  assert.equal(draft.channelMode, 'fallback_channel');
  assert.ok(draft.targetChannel);
  const lint = lintDraft(draft);
  assert.equal(lint.ok, true);
  assert.ok(lint.wordCount <= 75, `expected <=75 words for fallback channel, got ${lint.wordCount}`);
});

test('composeDraft uses Gemini API when geminiApiKey is provided', async () => {
  let calledUrl = '';
  const mockFetch = async (url) => {
    calledUrl = url;
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    subject: 'Bolna AI Voice API v2 × Aarav',
                    body: 'Hi Prateek,\n\nSaw Bolna Voice API v2 [1] and your work at Zomato [2]. I reduced webhook latency by 34% at Razorpay.\n\nOpen to a 10-minute chat?\n\nBest,\nAarav',
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };

  const draft = await composeDraft({
    profile: PROFILE,
    startup: STARTUP,
    founder: FOUNDER,
    emailEvidence: { tier: 'T2_handshake_accepted', sure: true, outcome: 'handshake_accepted', maskedEmail: 'p***@bolna.ai' },
    tone: 'builder',
    geminiApiKey: 'fake-gemini-key',
    fetchImpl: mockFetch,
  });

  assert.ok(calledUrl.includes('generativelanguage.googleapis.com'));
  assert.equal(draft.generator, 'gemini-3.5-flash-lite');
  assert.ok(draft.body.includes('[1]'));
  assert.equal(lintDraft(draft).ok, true);
});

test('composeDraft falls back to pastCompanies/education/hiring when no dated hook exists', async () => {
  const founderNoHook = {
    id: 'f-no-hook',
    name: 'Riya Sen',
    education: [{ text: 'IIT Delhi', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
    pastCompanies: [{ text: 'Flipkart', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
    publicHooks: [],
  };
  const draft = await composeDraft({
    profile: PROFILE,
    startup: STARTUP,
    founder: founderNoHook,
    emailEvidence: { tier: 'T3_pattern_from_2plus', sure: false, outcome: 'likely', maskedEmail: 'r***@acme.ai' },
    tone: 'crisp',
    geminiApiKey: '',
  });
  assert.equal(Boolean(draft.insufficientFacts), false);
  assert.ok(draft.body.includes('Flipkart'));
  assert.ok(draft.footnotes.length >= 1);
  assert.equal(lintDraft(draft).ok, true);
});

test('composeDraft returns insufficientFacts when no verified facts exist (never invents)', async () => {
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
  const draft = await composeDraft({
    profile: PROFILE,
    startup: emptyStartup,
    founder: emptyFounder,
    tone: 'crisp',
    geminiApiKey: '',
  });
  assert.equal(draft.insufficientFacts, true);
  assert.equal(draft.footnotes.length, 0);
  assert.equal(draft.body, '');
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

test('sendTestEmail enforces server-side TEST_RECIPIENT_EMAIL and falls back sender to TEST_RECIPIENT_EMAIL when BREVO_SENDER_EMAIL is unset', async () => {
  const safeTestOwner = ['owner-test', 'example.test'].join('@');
  const blockedRecipient = ['target-founder', 'example.test'].join('@');
  process.env.BREVO_API_KEY = 'fake-key';
  delete process.env.BREVO_SENDER_EMAIL;
  process.env.TEST_RECIPIENT_EMAIL = safeTestOwner;

  let capturedBody = null;
  const mockFetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ messageId: 'msg-999' }) };
  };

  const res = await sendTestEmail({
    subject: 'Hello',
    body: 'Hi there [1].',
    to: blockedRecipient,
    recipient: blockedRecipient,
    fetchImpl: mockFetch,
  });

  assert.equal(res.mode, 'brevo');
  assert.equal(res.messageId, 'msg-999');
  assert.equal(capturedBody.sender?.email, safeTestOwner);
  assert.deepEqual(capturedBody.to, [{ email: safeTestOwner }]);
  assert.equal(capturedBody.headers['X-Footnote-Test'], 'true');

  delete process.env.BREVO_API_KEY;
  delete process.env.TEST_RECIPIENT_EMAIL;
});
