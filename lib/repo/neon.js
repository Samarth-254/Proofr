import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export function createNeonRepo(databaseUrl) {
  const sql = neon(databaseUrl);

  return {
    mode: 'neon',
    degraded: false,

    async ping() {
      await sql`SELECT 1`;
    },

    async getStartups() {
      const rows = await sql`SELECT data FROM startups`;
      return rows.map((r) => r.data);
    },
    async getFounders() {
      const rows = await sql`SELECT data FROM founders`;
      return rows.map((r) => r.data);
    },
    async getEmailEvidenceMap() {
      const rows = await sql`SELECT founder_id, evidence FROM email_evidence`;
      const map = {};
      for (const r of rows) map[r.founder_id] = r.evidence;
      return map;
    },

    async createWorkspace(id, code) {
      const rows = await sql`
        INSERT INTO workspaces (id, code) VALUES (${id}, ${code})
        RETURNING id, code, created_at
      `;
      return { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at };
    },
    async getWorkspaceById(id) {
      const rows = await sql`SELECT id, code, created_at FROM workspaces WHERE id = ${id}`;
      return rows[0] ? { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at } : null;
    },
    async getWorkspaceByCode(code) {
      const rows = await sql`SELECT id, code, created_at FROM workspaces WHERE code = ${code}`;
      return rows[0] ? { id: rows[0].id, code: rows[0].code, createdAt: rows[0].created_at } : null;
    },
    async deleteWorkspace(id) {
      await sql`DELETE FROM workspaces WHERE id = ${id}`;
    },

    async getProfile(workspaceId) {
      const rows = await sql`SELECT data FROM profiles WHERE workspace_id = ${workspaceId}`;
      return rows[0] ? rows[0].data : null;
    },
    async saveProfile(workspaceId, profileData) {
      const saved = { ...profileData, updatedAt: new Date().toISOString() };
      await sql`
        INSERT INTO profiles (workspace_id, data, updated_at)
        VALUES (${workspaceId}, ${JSON.stringify(saved)}::jsonb, NOW())
        ON CONFLICT (workspace_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
      `;
      return saved;
    },

    async getLists(workspaceId) {
      const lists = await sql`SELECT id, name, created_at FROM lists WHERE workspace_id = ${workspaceId} ORDER BY created_at`;
      const items = await sql`
        SELECT li.list_id, li.founder_id FROM list_items li
        JOIN lists l ON l.id = li.list_id
        WHERE l.workspace_id = ${workspaceId}
      `;
      const byList = new Map();
      for (const it of items) {
        if (!byList.has(it.list_id)) byList.set(it.list_id, []);
        byList.get(it.list_id).push(it.founder_id);
      }
      return lists.map((l) => ({
        id: l.id,
        name: l.name,
        founderIds: byList.get(l.id) || [],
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
