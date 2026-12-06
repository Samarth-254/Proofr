import { NextResponse } from 'next/server';
import { withWorkspaceContext } from '@/lib/api-helpers.js';

export async function GET(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const url = new URL(req.url);
    const format = url.searchParams.get('format') || 'json';
    const data = await repo.exportWorkspace(workspace.id);

    if (format === 'csv') {
      const founders = await repo.getFounders();
      const startups = await repo.getStartups();
      const fMap = new Map(founders.map((f) => [f.id, f]));
      const sMap = new Map(startups.map((s) => [s.id, s]));

      const lines = ['founder_name,company,stage,updated_at,notes'];
      for (const p of data.pipeline || []) {
        const f = fMap.get(p.founderId);
        const s = f ? sMap.get(f.startupId) : null;
        const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
        lines.push(
          [esc(f?.name), esc(s?.name), esc(p.stage), esc(p.updatedAt), esc(p.notes)].join(',')
        );
      }
      return new NextResponse(lines.join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="footnote-outreach.csv"',
        },
      });
    }

    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="footnote-workspace.json"',
      },
    });
  });
}
