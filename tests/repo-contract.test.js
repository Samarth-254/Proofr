import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalRepo } from '../lib/repo/local.js';

function runRepoContractTests(name, makeRepo) {
  test(`${name}: loads canonical dataset`, async () => {
    const repo = await makeRepo();
    const startups = await repo.getStartups();
    const founders = await repo.getFounders();
    const ev = await repo.getEmailEvidenceMap();
    assert.ok(startups.length >= 50);
    assert.ok(founders.length >= 80);
    assert.ok(Object.keys(ev).length >= 80);
  });

  test(`${name}: workspace, profile, lists, drafts, pipeline, followups, sendLog lifecycle`, async () => {
    const repo = await makeRepo();
    const ws = await repo.createWorkspace('ws-test-1', 'FN-TEST-1234');
    assert.equal(ws.code, 'FN-TEST-1234');

    const byCode = await repo.getWorkspaceByCode('FN-TEST-1234');
    assert.equal(byCode.id, 'ws-test-1');

    await repo.saveProfile(ws.id, { name: 'Aarav', college: 'IIT Delhi' });
    const prof = await repo.getProfile(ws.id);
    assert.equal(prof.name, 'Aarav');

    const list = await repo.createList(ws.id, 'AI Delhi');
    const founders = await repo.getFounders();
    const fId = founders[0].id;
    await repo.addToList(ws.id, list.id, [fId]);
    const lists = await repo.getLists(ws.id);
    assert.deepEqual(lists[0].founderIds, [fId]);

    const draft = await repo.upsertDraft(ws.id, {
      founderId: fId,
      tone: 'crisp',
      subject: 'Hello',
      body: 'World',
      footnotes: [],
      status: 'draft',
    });
    assert.equal(draft.subject, 'Hello');

    const pipe1 = await repo.upsertPipeline(ws.id, fId, { stage: 'Drafted', notes: 'Init' });
    assert.equal(pipe1.stage, 'Drafted');
    const pipe2 = await repo.upsertPipeline(ws.id, fId, { stage: 'Test sent' });
    assert.equal(pipe2.stage, 'Test sent');
    assert.equal(pipe2.history.length, 2);

    await repo.logSend(ws.id, 'iphash1', 'msg-1', 'dry-run');
    const counts = await repo.countRecentSends(ws.id, 60);
    assert.equal(counts.workspaceCount, 1);
    assert.equal(counts.globalDayCount, 1);

    await repo.deleteWorkspace(ws.id);
    assert.equal(await repo.getWorkspaceById(ws.id), null);
  });
}

runRepoContractTests('LocalRepo', () =>
  createLocalRepo({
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
  })
);
