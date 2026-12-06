import test from 'node:test';
import assert from 'node:assert/strict';
import { lintDraft } from '../lib/services/composer.js';
import { createLocalRepo } from '../lib/repo/local.js';

function makeIsolatedRepo() {
  return createLocalRepo({
    isolatedStore: {
      workspaces: new Map(),
      profiles: new Map(),
      lists: new Map(),
      drafts: new Map(),
      pipeline: new Map(),
      followups: new Map(),
      activity: new Map(),
      sendLog: [],
    },
  });
}

test('lintDraft flags buzzwords, placeholders, missing footnotes, >120 words, and missing CTA', () => {
  const bad = lintDraft({
    subject: 'Synergy',
    body: 'Hi [INSERT NAME], we are a rockstar ninja team. ' + 'word '.repeat(125),
    footnotes: [],
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.checks.find((c) => c.id === 'grounded').pass, false);
  assert.equal(bad.checks.find((c) => c.id === 'length').pass, false);
  assert.equal(bad.checks.find((c) => c.id === 'buzzwords').pass, false);
  assert.equal(bad.checks.find((c) => c.id === 'cta').pass, false);
});

test('lintDraft passes clean concise draft with footnote and CTA', () => {
  const good = lintDraft({
    subject: 'Bolna AI × Aarav',
    body: 'Hi Prateek, saw your Voice API v2 launch [1]. I reduced webhook latency by 34% at Razorpay. Open to a 10-minute chat?',
    footnotes: [{ id: 1, label: 'HOOK', text: 'Launch', sourceUrl: 'https://bolna.ai' }],
  });
  assert.equal(good.ok, true);
  assert.ok(good.wordCount <= 120);
});

test('DB-backed rate limit counts workspace hourly sends and global daily sends', async () => {
  const repo = makeIsolatedRepo();
  const ws1 = await repo.createWorkspace('ws-1', 'FN-1111-1111');
  const ws2 = await repo.createWorkspace('ws-2', 'FN-2222-2222');

  for (let i = 0; i < 5; i++) {
    await repo.logSend(ws1.id, 'ip1', `msg-${i}`, 'dry-run');
  }
  await repo.logSend(ws2.id, 'ip2', 'msg-other', 'dry-run');

  const c1 = await repo.countRecentSends(ws1.id, 60);
  const c2 = await repo.countRecentSends(ws2.id, 60);
  assert.equal(c1.workspaceCount, 5); // hits 5/hr limit
  assert.equal(c2.workspaceCount, 1); // isolated per workspace
  assert.equal(c1.globalDayCount, 6); // shared global daily counter
});
