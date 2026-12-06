import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFounderMatch } from '../lib/services/matcher.js';

const MOCK_PROFILE = {
  college: 'IIT Bombay',
  pastCompanies: ['Google'],
  skills: ['Python', 'TypeScript', 'PostgreSQL'],
  targetSectors: ['AI'],
  targetCities: ['Bengaluru'],
  targetStages: ['Seed'],
  spikes: [{ text: 'Built a Postgres query optimizer in Python (2025).', pinned: true }],
};

const MOCK_STARTUP = {
  id: 'acme-ai',
  name: 'Acme AI',
  sector: 'AI',
  stage: 'Seed',
  city: 'Bengaluru',
  whatTheyBuild: { text: 'AI Postgres copilot', sourceUrl: 'https://acme.ai', confidence: 'high' },
  stackSignals: [{ text: 'Hires for Python', sourceUrl: 'https://acme.ai/jobs', confidence: 'high' }],
  hiringSignal: { isHiring: true, roles: [{ title: 'Intern', url: 'https://acme.ai/jobs', isInternFriendly: true }] },
  entryLevelFriendly: { flag: true, evidence: { text: 'Open entry-level role: Intern', sourceUrl: 'https://acme.ai/jobs', confidence: 'high' } },
  discoveredFrom: 'https://acme.ai',
};

const MOCK_FOUNDER = {
  id: 'acme-ai-riya',
  name: 'Riya Sen',
  education: [{ text: 'IIT Bombay', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
  pastCompanies: [{ text: 'Google', sourceUrl: 'https://acme.ai/about', confidence: 'high' }],
  publicHooks: [{ title: 'Launch HN: Acme AI', sourceUrl: 'https://news.ycombinator.com', publishedAt: '2026-01-10', kind: 'launch' }],
};

test('scoreFounderMatch is deterministic and returns sourced reasons', () => {
  const a = scoreFounderMatch(MOCK_PROFILE, MOCK_STARTUP, MOCK_FOUNDER, { outcome: 'confirmed' });
  const b = scoreFounderMatch(MOCK_PROFILE, MOCK_STARTUP, MOCK_FOUNDER, { outcome: 'confirmed' });
  assert.deepEqual(a, b);
  assert.ok(a.score >= 80);
  assert.ok(a.reasons.length >= 3);
  for (const r of a.reasons) {
    assert.ok(r.sourceUrl.startsWith('https://'));
  }
});
