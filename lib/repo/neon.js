import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export function createNeonRepo(databaseUrl) {
  const sql = neon(databaseUrl);

  async function loadDatasetOnce() {
    if (!globalThis.__footnoteNeonDatasetCache) {
      globalThis.__footnoteNeonDatasetCache = Promise.all([
        sql`SELECT data FROM startups`,
        sql`SELECT data FROM founders`,
        sql`SELECT founder_id, masked_email, outcome, evidence, checked_at FROM email_evidence`,
      ]).then(([sRows, fRows, eRows]) => {
        const startups = sRows.map((r) => r.data).filter((s) => s?.active !== false);
        const founders = fRows.map((r) => r.data).filter((f) => f?.active !== false);
        const activeFounderIds = new Set(founders.map((f) => f.id));
        const evidenceMap = {};
        for (const r of eRows) {
          if (!activeFounderIds.has(r.founder_id)) continue;
          evidenceMap[r.founder_id] = {
            ...(r.evidence || {}),
            founderId: r.founder_id,
            maskedEmail: r.evidence?.maskedEmail || r.masked_email,
            outcome: r.evidence?.outcome || r.outcome,
            checkedAt: r.checked_at,
          };
        }
        return {
          startups,
          founders,
          evidenceMap,
        };
      });
    }
    return globalThis.__footnoteNeonDatasetCache;
  }

  return {
    mode: 'neon',
    degraded: false,

    async ping() {
      await sql`SELECT 1`;
    },

    async getStartups() {
      return (await loadDatasetOnce()).startups;
    },
    async getFounders() {
      return (await loadDatasetOnce()).founders;
    },
    async getEmailEvidenceMap() {
      return (await loadDatasetOnce()).evidenceMap;
    },

    async createWorkspace(id, code) {
      const rows = await sql`
        INSERT INTO workspaces (id, code) VALUES (${id}, ${code})
        RETURNING id, code, created_at
      `;
      const ws = { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at };
      if (!globalThis.__footnoteWsCache) globalThis.__footnoteWsCache = new Map();
      globalThis.__footnoteWsCache.set(id, ws);
      return ws;
    },
    async getWorkspaceById(id) {
      if (!globalThis.__footnoteWsCache) globalThis.__footnoteWsCache = new Map();
      if (globalThis.__footnoteWsCache.has(id)) return globalThis.__footnoteWsCache.get(id);
      const rows = await sql`SELECT id, code, created_at FROM workspaces WHERE id = ${id}`;
      const ws = rows[0] ? { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at } : null;
      if (ws) globalThis.__footnoteWsCache.set(id, ws);
      return ws;
    },
    async getWorkspaceByCode(code) {
      const rows = await sql`SELECT id, code, created_at FROM workspaces WHERE code = ${code}`;
      return rows[0] ? { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at } : null;
    },
    async deleteWorkspace(id) {
      if (globalThis.__footnoteWsCache) globalThis.__footnoteWsCache.delete(id);
      if (globalThis.__footnoteProfileCache) globalThis.__footnoteProfileCache.delete(id);
      await sql`DELETE FROM workspaces WHERE id = ${id}`;
    },

    async getProfile(workspaceId) {
      if (!globalThis.__footnoteProfileCache) globalThis.__footnoteProfileCache = new Map();
      if (globalThis.__footnoteProfileCache.has(workspaceId)) {
        return globalThis.__footnoteProfileCache.get(workspaceId);
      }
      const rows = await sql`SELECT data FROM profiles WHERE workspace_id = ${workspaceId}`;
      const prof = rows[0] ? rows[0].data : null;
      globalThis.__footnoteProfileCache.set(workspaceId, prof);
      return prof;
    },
    async saveProfile(workspaceId, profileData) {
      const saved = { ...profileData, updatedAt: new Date().toISOString() };
      await sql`
        INSERT INTO profiles (workspace_id, data, updated_at)
        VALUES (${workspaceId}, ${JSON.stringify(saved)}::jsonb, NOW())
        ON CONFLICT (workspace_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
      `;
      if (!globalThis.__footnoteProfileCache) globalThis.__footnoteProfileCache = new Map();
      globalThis.__footnoteProfileCache.set(workspaceId, saved);
      return saved;
    },

    async getLists(workspaceId) {
      const rows = await sql`
        SELECT l.id, l.name, l.created_at,
               COALESCE(array_agg(li.founder_id) FILTER (WHERE li.founder_id IS NOT NULL), '{}') AS founder_ids
        FROM lists l
        LEFT JOIN list_items li ON li.list_id = l.id
        WHERE l.workspace_id = ${workspaceId}
        GROUP BY l.id, l.name, l.created_at
        ORDER BY l.created_at
      `;
      return rows.map((l) => ({
        id: l.id,
        name: l.name,
        founderIds: l.founder_ids || [],
        createdAt: l.created_at,
      }));
    },
    async createList(workspaceId, name) {
      const id = crypto.randomUUID();
      const rows = await sql`
        INSERT INTO lists (id, workspace_id, name) VALUES (${id}, ${workspaceId}, ${name})
        RETURNING id, name, created_at
      `;
      return { id: rows[0].id, name: rows[0].name, founderIds: [], createdAt: rows[0].created_at };
    },
    async renameList(workspaceId, listId, name) {
      await sql`UPDATE lists SET name = ${name} WHERE id = ${listId} AND workspace_id = ${workspaceId}`;
    },
    async deleteList(workspaceId, listId) {
      await sql`DELETE FROM lists WHERE id = ${listId} AND workspace_id = ${workspaceId}`;
    },
    async addToList(workspaceId, listId, founderIds) {
      const owns = await sql`SELECT id FROM lists WHERE id = ${listId} AND workspace_id = ${workspaceId}`;
      if (!owns[0]) return;
      for (const fid of founderIds) {
        await sql`
          INSERT INTO list_items (list_id, founder_id) VALUES (${listId}, ${fid})
          ON CONFLICT DO NOTHING
        `;
      }
    },
    async removeFromList(workspaceId, listId, founderId) {
      await sql`
        DELETE FROM list_items li USING lists l
        WHERE li.list_id = l.id AND l.workspace_id = ${workspaceId} AND li.list_id = ${listId} AND li.founder_id = ${founderId}
      `;
    },

    async getDrafts(workspaceId) {
      const rows = await sql`SELECT * FROM drafts WHERE workspace_id = ${workspaceId} ORDER BY updated_at DESC`;
      return rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        tone: r.tone,
        subject: r.subject,
        body: r.body,
        footnotes: r.footnotes,
        status: r.status,
        scheduledAt: r.scheduled_at,
        updatedAt: r.updated_at,
      }));
    },
    async upsertDraft(workspaceId, draft) {
      const id = draft.id || crypto.randomUUID();
      const rows = await sql`
        INSERT INTO drafts (id, workspace_id, founder_id, tone, subject, body, footnotes, status, scheduled_at, updated_at)
        VALUES (${id}, ${workspaceId}, ${draft.founderId}, ${draft.tone}, ${draft.subject}, ${draft.body}, ${JSON.stringify(draft.footnotes || [])}::jsonb, ${draft.status || 'draft'}, ${draft.scheduledAt || null}, NOW())
        ON CONFLICT (id) DO UPDATE SET
          tone = EXCLUDED.tone, subject = EXCLUDED.subject, body = EXCLUDED.body,
          footnotes = EXCLUDED.footnotes, status = EXCLUDED.status, scheduled_at = EXCLUDED.scheduled_at, updated_at = NOW()
        RETURNING *
      `;
      const r = rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        tone: r.tone,
        subject: r.subject,
        body: r.body,
        footnotes: r.footnotes,
        status: r.status,
        scheduledAt: r.scheduled_at,
        updatedAt: r.updated_at,
      };
    },
    async deleteDraft(workspaceId, draftId) {
      await sql`DELETE FROM drafts WHERE id = ${draftId} AND workspace_id = ${workspaceId}`;
    },

    async getPipeline(workspaceId) {
      const rows = await sql`SELECT * FROM pipeline WHERE workspace_id = ${workspaceId} ORDER BY updated_at DESC`;
      return rows.map((r) => ({
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        stage: r.stage,
        notes: r.notes,
        nextFollowupAt: r.next_followup_at,
        history: r.history,
        updatedAt: r.updated_at,
      }));
    },
    async upsertPipeline(workspaceId, founderId, patch) {
      const existing = await sql`SELECT * FROM pipeline WHERE workspace_id = ${workspaceId} AND founder_id = ${founderId}`;
      const now = new Date().toISOString();
      const cur = existing[0];
      const stage = patch.stage || cur?.stage || 'Drafted';
      const notes = patch.notes !== undefined ? patch.notes : (cur?.notes || '');
      const nextFollowupAt = patch.nextFollowupAt !== undefined ? patch.nextFollowupAt : (cur?.next_followup_at || null);
      const history = [...(cur?.history || [])];
      if (!cur) history.push({ from: null, to: stage, at: now });
      else if (patch.stage && patch.stage !== cur.stage) history.push({ from: cur.stage, to: patch.stage, at: now });

      const rows = await sql`
        INSERT INTO pipeline (workspace_id, founder_id, stage, notes, next_followup_at, history, updated_at)
        VALUES (${workspaceId}, ${founderId}, ${stage}, ${notes}, ${nextFollowupAt}, ${JSON.stringify(history)}::jsonb, NOW())
        ON CONFLICT (workspace_id, founder_id) DO UPDATE SET
          stage = EXCLUDED.stage, notes = EXCLUDED.notes, next_followup_at = EXCLUDED.next_followup_at,
          history = EXCLUDED.history, updated_at = NOW()
        RETURNING *
      `;
      const r = rows[0];
      return {
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        stage: r.stage,
        notes: r.notes,
        nextFollowupAt: r.next_followup_at,
        history: r.history,
        updatedAt: r.updated_at,
      };
    },

    async getFollowups(workspaceId) {
      const rows = await sql`SELECT * FROM followups WHERE workspace_id = ${workspaceId} ORDER BY due_at ASC`;
      return rows.map((r) => ({
        id: r.id,
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        dayOffset: r.day_offset,
        dueAt: r.due_at,
        subject: r.subject,
        body: r.body,
        status: r.status,
        updatedAt: r.updated_at,
      }));
    },
    async getDueFollowupsCount(workspaceId) {
      const rows = await sql`
        SELECT COUNT(*)::int AS cnt FROM followups
        WHERE workspace_id = ${workspaceId} AND status = 'due'
      `;
      return rows[0]?.cnt || 0;
    },
    async upsertFollowup(workspaceId, item) {
      const id = item.id || crypto.randomUUID();
      const rows = await sql`
        INSERT INTO followups (id, workspace_id, founder_id, day_offset, due_at, subject, body, status, updated_at)
        VALUES (${id}, ${workspaceId}, ${item.founderId}, ${item.dayOffset}, ${item.dueAt}, ${item.subject}, ${item.body}, ${item.status || 'due'}, NOW())
        ON CONFLICT (id) DO UPDATE SET
          subject = EXCLUDED.subject, body = EXCLUDED.body, status = EXCLUDED.status, due_at = EXCLUDED.due_at, updated_at = NOW()
        RETURNING *
      `;
      const r = rows[0];
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        founderId: r.founder_id,
        dayOffset: r.day_offset,
        dueAt: r.due_at,
        subject: r.subject,
        body: r.body,
        status: r.status,
        updatedAt: r.updated_at,
      };
    },

    async getActivity(workspaceId, limit = 40) {
      const rows = await sql`SELECT * FROM activity WHERE workspace_id = ${workspaceId} ORDER BY at DESC LIMIT ${limit}`;
      return rows.map((r) => ({ id: r.id, workspaceId: r.workspace_id, type: r.type, meta: r.meta, at: r.at }));
    },
    async logActivity(workspaceId, type, meta = {}) {
      const id = crypto.randomUUID();
      await sql`INSERT INTO activity (id, workspace_id, type, meta) VALUES (${id}, ${workspaceId}, ${type}, ${JSON.stringify(meta)}::jsonb)`;
    },

    async countRecentSends(workspaceId, windowMinutes = 60) {
      const wsRows = await sql`
        SELECT COUNT(*)::int AS cnt FROM send_log
        WHERE workspace_id = ${workspaceId} AND created_at >= NOW() - (${windowMinutes} * INTERVAL '1 minute')
      `;
      const dayRows = await sql`
        SELECT COUNT(*)::int AS cnt FROM send_log
        WHERE created_at >= NOW() - INTERVAL '24 hours'
      `;
      return {
        workspaceCount: wsRows[0]?.cnt || 0,
        globalDayCount: dayRows[0]?.cnt || 0,
      };
    },
    async logSend(workspaceId, ipHash, messageId, status) {
      const id = crypto.randomUUID();
      await sql`
        INSERT INTO send_log (id, workspace_id, ip_hash, message_id, status)
        VALUES (${id}, ${workspaceId}, ${ipHash}, ${messageId}, ${status})
      `;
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
