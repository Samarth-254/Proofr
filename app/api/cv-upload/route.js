import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { withWorkspaceContext } from '@/lib/api-helpers.js';
import { parseCvPdfWithGemini } from '@/lib/services/gemini-cv.js';

const UPLOAD_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'footnote-uploads')
  : path.join(process.cwd(), 'private', 'uploads');
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req) {
  return withWorkspaceContext(async ({ repo, workspace }) => {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'PDF file is required.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'PDF must be under 5 MB.' }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    if (!buf.subarray(0, 4).toString('utf8').startsWith('%PDF')) {
      return NextResponse.json({ error: 'Invalid PDF header.' }, { status: 400 });
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const safeId = workspace.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const dest = path.join(UPLOAD_DIR, `${safeId}.pdf`);
    await fs.writeFile(dest, buf);

    const safeName = String(file.name || 'resume.pdf').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    await fs.writeFile(path.join(UPLOAD_DIR, `${safeId}.meta.json`), JSON.stringify({ fileName: safeName, bytes: buf.length, uploadedAt: new Date().toISOString() }));
    await repo.logActivity(workspace.id, 'cv_stored_server', { fileName: safeName, bytes: buf.length });

    let parsed = null;
    let parseError = null;
    if (process.env.GEMINI_API_KEY) {
      try {
        parsed = await parseCvPdfWithGemini(buf);
      } catch (err) {
        parseError = err.message;
      }
    }

    return NextResponse.json({
      stored: true,
      fileName: safeName,
      bytes: buf.length,
      parsed,
      ...(parseError ? { parseError } : {}),
    });
  });
}

export async function GET() {
  return withWorkspaceContext(async ({ workspace }) => {
    const safeId = workspace.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const dest = path.join(UPLOAD_DIR, `${safeId}.pdf`);
    try {
      const buf = await fs.readFile(dest);
      return new NextResponse(buf, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="cv.pdf"',
        },
      });
    } catch {
      return NextResponse.json({ error: 'No CV stored on server yet.' }, { status: 404 });
    }
  });
}
