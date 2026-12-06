import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function loadCanonicalData() {
  const dataDir = path.join(process.cwd(), 'data');
  const startups = JSON.parse(fs.readFileSync(path.join(dataDir, 'startups.json'), 'utf8'));
  const founders = JSON.parse(fs.readFileSync(path.join(dataDir, 'founders.json'), 'utf8'));
  const bench = JSON.parse(fs.readFileSync(path.join(dataDir, 'email-benchmark.json'), 'utf8'));
  const evidenceMap = {};
  for (const e of bench.entries || []) {
    evidenceMap[e.founderId] = e;
  }
  return { startups, founders, evidenceMap };
}

function getStore() {
  if (!globalThis.__footnoteLocalStore) {
    globalThis.__footnoteLocalStore = {
      workspaces: new Map(),
      profiles: new Map(),
      lists: new Map(),
      drafts: new Map(),
      pipeline: new Map(),
      followups: new Map(),
      activity: new Map(),
      sendLog: [],
    };
  }
  return globalThis.__footnoteLocalStore;
}

export function createLocalRepo({ degraded = false, isolatedStore = null } = {}) {
  const store = isolatedStore || getStore();
  let cachedData = null;
  const data = () => {
    if (!cachedData) cachedData = loadCanonicalData();
    return cachedData;
  };

  return {
    mode: 'local',
    degraded,

    async getStartups() {
      return data().startups;
    },
    async getFounders() {
      return data().founders;
    },
    async getEmailEvidenceMap() {
      return data().evidenceMap;
    },

    async createWorkspace(id, code) {
      const ws = { id, code, createdAt: new Date().toISOString() };
      store.workspaces.set(id, ws);
      return ws;
    },
    async getWorkspaceById(id) {
      return store.workspaces.get(id) || null;
    },
    async getWorkspaceByCode(code) {
      for (const ws of store.workspaces.values()) {
        if (ws.code === code) return ws;
      }
      return null;
    },
    async deleteWorkspace(id) {
      store.workspaces.delete(id);
      store.profiles.delete(id);
      store.lists.delete(id);
      store.drafts.delete(id);
      store.pipeline.delete(id);
      store.followups.delete(id);
      store.activity.delete(id);
    },

    async getProfile(workspaceId) {
      return store.profiles.get(workspaceId) || null;
    },
    async saveProfile(workspaceId, profileData) {
      const saved = { ...profileData, updatedAt: new Date().toISOString() };
      store.profiles.set(workspaceId, saved);
      return saved;
    },

    async getLists(workspaceId) {
      return store.lists.get(workspaceId) || [];
    },
    async createList(workspaceId, name) {
      const list = {
        id: crypto.randomUUID(),
        name,
        founderIds: [],
        createdAt: new Date().toISOString(),
      };
      const arr = store.lists.get(workspaceId) || [];
      arr.push(list);
      store.lists.set(workspaceId, arr);
      return list;
    },
    async renameList(workspaceId, listId, name) {
      const arr = store.lists.get(workspaceId) || [];
      const item = arr.find((l) => l.id === listId);
      if (item) item.name = name;
    },
    async deleteList(workspaceId, listId) {
      const arr = store.lists.get(workspaceId) || [];
      store.lists.set(workspaceId, arr.filter((l) => l.id !== listId));
    },
    async addToList(workspaceId, listId, founderIds) {
      const arr = store.lists.get(workspaceId) || [];
      const item = arr.find((l) => l.id === listId);
      if (!item) return;
      const set = new Set(item.founderIds);
      for (const fid of founderIds) set.add(fid);
      item.founderIds = [...set];
    },
    async removeFromList(workspaceId, listId, founderId) {
      const arr = store.lists.get(workspaceId) || [];
      const item = arr.find((l) => l.id === listId);
      if (item) item.founderIds = item.founderIds.filter((f) => f !== founderId);
    },

    async getDrafts(workspaceId) {
      return store.drafts.get(workspaceId) || [];
    },
    async upsertDraft(workspaceId, draft) {
      const arr = store.drafts.get(workspaceId) || [];
      const now = new Date().toISOString();
      const id = draft.id || crypto.randomUUID();
      const next = { ...draft, id, workspaceId, updatedAt: now };
      const idx = arr.findIndex((d) => d.id === id);
      if (idx >= 0) arr[idx] = next;
      else arr.unshift(next);
      store.drafts.set(workspaceId, arr);
      return next;
    },
    async deleteDraft(workspaceId, draftId) {
      const arr = store.drafts.get(workspaceId) || [];
      store.drafts.set(workspaceId, arr.filter((d) => d.id !== draftId));
    },

    async getPipeline(workspaceId) {
      return store.pipeline.get(workspaceId) || [];
    },
    async upsertPipeline(workspaceId, founderId, patch) {
      const arr = store.pipeline.get(workspaceId) || [];
      const idx = arr.findIndex((p) => p.founderId === founderId);
      const now = new Date().toISOString();
      if (idx >= 0) {
        const cur = arr[idx];
        const history = [...(cur.history || [])];
        if (patch.stage && patch.stage !== cur.stage) {
          history.push({ from: cur.stage, to: patch.stage, at: now });
        }
        arr[idx] = { ...cur, ...patch, history, updatedAt: now };
        store.pipeline.set(workspaceId, arr);
        return arr[idx];
      }
      const created = {
        workspaceId,
        founderId,
        stage: patch.stage || 'Drafted',
        notes: patch.notes || '',
        nextFollowupAt: patch.nextFollowupAt || null,
        history: [{ from: null, to: patch.stage || 'Drafted', at: now }],
        updatedAt: now,
      };
      arr.push(created);
      store.pipeline.set(workspaceId, arr);
      return created;
    },

    async getFollowups(workspaceId) {
      return store.followups.get(workspaceId) || [];
    },
    async getDueFollowupsCount(workspaceId) {
      return (store.followups.get(workspaceId) || []).filter((f) => f.status === 'due').length;
    },
    async upsertFollowup(workspaceId, item) {
      const arr = store.followups.get(workspaceId) || [];
      const now = new Date().toISOString();
      const id = item.id || crypto.randomUUID();
      const next = { ...item, id, workspaceId, updatedAt: now };
      const idx = arr.findIndex((f) => f.id === id);
      if (idx >= 0) arr[idx] = next;
      else arr.push(next);
      store.followups.set(workspaceId, arr);
      return next;
    },

    async getActivity(workspaceId, limit = 40) {
      const arr = store.activity.get(workspaceId) || [];
      return arr.slice(0, limit);
    },
    async logActivity(workspaceId, type, meta = {}) {
      const arr = store.activity.get(workspaceId) || [];
      arr.unshift({
        id: crypto.randomUUID(),
        workspaceId,
        type,
        meta,
        at: new Date().toISOString(),
      });
      store.activity.set(workspaceId, arr.slice(0, 200));
    },

    async countRecentSends(workspaceId, windowMinutes = 60) {
      const now = Date.now();
      const hourCutoff = now - windowMinutes * 60 * 1000;
      const dayCutoff = now - 24 * 60 * 60 * 1000;
      let workspaceCount = 0;
      let globalDayCount = 0;
      for (const s of store.sendLog) {
        const t = new Date(s.createdAt).getTime();
        if (t >= dayCutoff) globalDayCount++;
        if (s.workspaceId === workspaceId && t >= hourCutoff) workspaceCount++;
      }
      return { workspaceCount, globalDayCount };
    },
    async logSend(workspaceId, ipHash, messageId, status) {
      store.sendLog.push({
        id: crypto.randomUUID(),
        workspaceId,
        ipHash,
        messageId,
        status,
        createdAt: new Date().toISOString(),
      });
    },

    async exportWorkspace(workspaceId) {
      return {
        workspace: await this.getWorkspaceById(workspaceId),
        profile: await this.getProfile(workspaceId),
        lists: await this.getLists(workspaceId),
        drafts: await this.getDrafts(workspaceId),
        pipeline: await this.getPipeline(workspaceId),
        followups: await this.getFollowups(workspaceId),
        activity: await this.getActivity(workspaceId, 200),
      };
    },
  };
}
