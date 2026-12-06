'use client';

import React, { useState } from 'react';
import { Upload, Sparkles, Pin, Trash2, Check, Loader2, FileCheck2 } from 'lucide-react';
import { parseCvText, DEMO_PERSONA } from '@/lib/services/cv-parser';
import { Chip, SectionHeader } from './ui/ManuscriptPrimitives';

const EMPTY_PROFILE = {
  name: '',
  college: '',
  graduationYear: '2026',
  pastCompanies: [],
  skills: [],
  targetSectors: ['AI', 'Devtools', 'Fintech'],
  targetCities: ['Bengaluru', 'Delhi-NCR'],
  targetStages: ['Seed', 'Series A'],
  whySmallStartups: '',
  whatBuiltProudOf: '',
  lookingForRole: 'Software Engineering Intern / New Grad',
  githubUrl: '',
  portfolioUrl: '',
  defaultTone: 'crisp',
  signature: '',
  followupCadence: [3, 7, 14],
  spikes: [],
};

const SECTORS = ['AI', 'Devtools', 'Fintech', 'B2B SaaS', 'Consumer', 'Health', 'Climate', 'Hiring/Edtech'];
const CITIES = ['Bengaluru', 'Delhi-NCR', 'Mumbai', 'Hyderabad', 'Pune', 'Chennai'];

export default function ProfileClient({ initialProfile, initialStoredCv = null }) {
  const [profile, setProfile] = useState(() => ({ ...EMPTY_PROFILE, ...(initialProfile || {}) }));
  const [whatWeRead, setWhatWeRead] = useState([]);
  const [storedPdfName, setStoredPdfName] = useState(initialStoredCv?.fileName || null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setToast({ type: 'error', msg: 'PDF must be under 5 MB.' });
      return;
    }
    setParsing(true);
    setToast(null);
    try {
      // 1. Upload & parse via Gemini Vision + structured schema on server
      const fd = new FormData();
      fd.append('file', file);
      const upRes = await fetch('/api/cv-upload', { method: 'POST', body: fd });
      const upData = upRes.ok ? await upRes.json() : null;
      if (upData?.stored) setStoredPdfName(upData.fileName);

      let parsed = upData?.parsed || null;

      // 2. Fallback to browser pdfjs-dist only if Gemini parser was unavailable
      if (!parsed) {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: buf }).promise;
        let fullText = '';
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const content = await page.getTextContent();
          fullText += content.items.map((it) => it.str).join('\n') + '\n';
        }
        const heuristic = parseCvText(fullText);
        parsed = {
          ...heuristic,
          college: heuristic.education[0] || '',
          parser: 'browser-fallback',
        };
      }

      setWhatWeRead(parsed.whatWeRead || []);
      setProfile((prev) => ({
        ...prev,
        name: parsed.name || prev.name,
        college: parsed.college || prev.college,
        graduationYear: parsed.graduationYear || prev.graduationYear,
        pastCompanies: parsed.pastCompanies?.length ? parsed.pastCompanies : prev.pastCompanies,
        skills: parsed.skills?.length ? parsed.skills : prev.skills,
        lookingForRole: parsed.lookingForRole || prev.lookingForRole,
        whatBuiltProudOf: parsed.whatBuiltProudOf || prev.whatBuiltProudOf,
        whySmallStartups: parsed.whySmallStartups || prev.whySmallStartups,
        githubUrl: parsed.githubUrl || prev.githubUrl,
        portfolioUrl: parsed.portfolioUrl || prev.portfolioUrl,
        spikes: parsed.spikes?.length ? parsed.spikes : prev.spikes,
        signature:
          prev.signature ||
          (parsed.name ? `Best,\n${parsed.name}${parsed.college ? `\n${parsed.college}` : ''}` : ''),
      }));

      setToast({
        type: 'ok',
        msg:
          parsed.parser === 'gemini-3.5-flash-lite-vision'
            ? `Resume parsed & stored on server (${upData.fileName}). Review & click Save Profile.`
            : `Parsed locally (${upData?.parseError || 'fallback'}). Review & click Save Profile.`,
      });
    } catch (err) {
      setToast({ type: 'error', msg: `Could not parse PDF: ${err.message}` });
    } finally {
      setParsing(false);
    }
  }

  function loadDemo() {
    setProfile(DEMO_PERSONA);
    setWhatWeRead([
      { field: 'college', value: DEMO_PERSONA.college, snippet: 'B.Tech CS, NSUT Delhi (2026)' },
      { field: 'pastCompanies', value: DEMO_PERSONA.pastCompanies.join(', '), snippet: 'Razorpay, Postman' },
      { field: 'skills', value: DEMO_PERSONA.skills.join(', '), snippet: DEMO_PERSONA.skills.join(', ') },
    ]);
    setToast({ type: 'ok', msg: 'Demo persona loaded. Click Save Profile to persist.' });
  }

  async function saveProfile(e) {
    e?.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile');
      setProfile(data.profile);
      setToast({ type: 'ok', msg: 'Profile saved to workspace.' });
    } catch (err) {
      setToast({ type: 'error', msg: err.message });
    } finally {
      setSaving(false);
    }
  }

  function toggleArrayField(field, val) {
    setProfile((p) => {
      const cur = p[field] || [];
      return {
        ...p,
        [field]: cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val],
      };
    });
  }

  return (
    <form onSubmit={saveProfile} className="space-y-8">
      <SectionHeader
        eyebrow="01 / YOUR BACKGROUND"
        title="Your profile & Spikes"
        italicWord="Spikes"
        subtitle="Your uploaded resume is stored privately on the server. Confirm or edit the extracted facts and Spikes below."
        right={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadDemo}
              className="inline-flex items-center gap-1.5 border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-2 font-mono text-xs hover:border-[var(--ink)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--proof-red)]" strokeWidth={1.5} />
              Load Demo Persona
            </button>
            <button
              type="submit"
              disabled={saving || parsing}
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Check className="h-3.5 w-3.5" strokeWidth={1.5} />}
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        }
      />

      {toast && (
        <div
          className={`border px-4 py-2.5 font-mono text-xs ${
            toast.type === 'error'
              ? 'border-[var(--proof-red)] bg-[var(--proof-red)]/10 text-[var(--proof-red)]'
              : 'border-[var(--verified)] bg-[var(--verified)]/10 text-[var(--verified)]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Upload + What we read */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            1. Uploaded Resume (&lt;5 MB PDF)
          </h2>
          {storedPdfName && (
            <div className="flex items-center justify-between border border-[var(--verified)]/50 bg-[var(--verified)]/10 px-3.5 py-2.5 font-mono text-xs">
              <span className="inline-flex items-center gap-2 truncate text-[var(--ink)]">
                <FileCheck2 className="h-4 w-4 text-[var(--verified)] shrink-0" strokeWidth={1.5} />
                <span className="truncate font-semibold">{storedPdfName}</span>
              </span>
              <a
                href="/api/cv-upload"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-[var(--proof-red)] shrink-0 ml-2 font-semibold"
              >
                View PDF ↗
              </a>
            </div>
          )}
          <label className="flex cursor-pointer flex-col items-center justify-center border border-dashed border-[var(--ink-2)] bg-[var(--paper-2)]/40 p-6 text-center hover:bg-[var(--paper-2)]">
            {parsing ? (
              <div className="space-y-2 py-2">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--proof-red)] mx-auto" strokeWidth={1.75} />
                <span className="block font-mono text-xs text-[var(--ink)] font-semibold">
                  Uploading &amp; extracting resume facts…
                </span>
                <div className="h-2.5 w-40 mx-auto animate-pulse bg-[var(--paper)] border border-[var(--rule)]/50" />
              </div>
            ) : (
              <>
                <Upload className="h-5 w-5 text-[var(--ink-2)] mb-2" strokeWidth={1.5} />
                <span className="font-mono text-xs text-[var(--ink)]">
                  {storedPdfName ? 'Replace uploaded PDF resume' : 'Upload PDF resume'}
                </span>
                <span className="mt-1 text-[11px] text-[var(--ink-2)]">
                  Stored securely on server · Extracts facts &amp; Spikes
                </span>
              </>
            )}
            <input type="file" accept="application/pdf" onChange={handlePdfUpload} className="hidden" />
          </label>

          {whatWeRead.length > 0 && (
            <div className="space-y-2 border-t border-[var(--rule)] pt-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
                WHAT WE READ (SOURCE SNIPPETS)
              </p>
              {whatWeRead.map((item, i) => (
                <div key={i} className="border-l-2 border-[var(--proof-red)] pl-3 text-xs">
                  <span className="font-mono text-[10px] uppercase text-[var(--ink-2)]">
                    {item.field}:
                  </span>{' '}
                  <strong className="text-[var(--ink)]">{item.value}</strong>
                  {item.snippet && (
                    <p className="font-mono text-[10px] text-[var(--ink-2)] truncate">
                      “{item.snippet}”
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Core Identity & Preferences */}
        <div className="lg:col-span-7 border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            2. Confirmed Facts &amp; Preferences
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Full name</label>
              <input
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">College / University</label>
              <input
                value={profile.college}
                onChange={(e) => setProfile({ ...profile, college: e.target.value })}
                placeholder="e.g. IIT Delhi, NSUT, BITS Pilani"
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Past companies (comma-separated)</label>
              <input
                value={(profile.pastCompanies || []).join(', ')}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    pastCompanies: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                placeholder="e.g. Razorpay, Postman"
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Skills (comma-separated)</label>
              <input
                value={(profile.skills || []).join(', ')}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                placeholder="e.g. TypeScript, Python, PostgreSQL"
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="block font-mono text-[11px] text-[var(--ink-2)]">Target Sectors</label>
            <div className="flex flex-wrap gap-1.5">
              {SECTORS.map((s) => {
                const on = (profile.targetSectors || []).includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleArrayField('targetSectors', s)}
                    className={`border px-2.5 py-1 font-mono text-[11px] ${
                      on
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                        : 'border-[var(--rule)] bg-[var(--paper-2)] text-[var(--ink-2)]'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-mono text-[11px] text-[var(--ink-2)]">Target Cities</label>
            <div className="flex flex-wrap gap-1.5">
              {CITIES.map((c) => {
                const on = (profile.targetCities || []).includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleArrayField('targetCities', c)}
                    className={`border px-2.5 py-1 font-mono text-[11px] ${
                      on
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                        : 'border-[var(--rule)] bg-[var(--paper-2)] text-[var(--ink-2)]'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3 Short Questions + 5 Spikes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
            3. Three Short Questions
          </h2>
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">
              What role are you targeting?
            </label>
            <input
              value={profile.lookingForRole}
              onChange={(e) => setProfile({ ...profile, lookingForRole: e.target.value })}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">
              Why early-stage Indian startups?
            </label>
            <textarea
              rows={2}
              value={profile.whySmallStartups}
              onChange={(e) => setProfile({ ...profile, whySmallStartups: e.target.value })}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">
              What are you proudest of building?
            </label>
            <textarea
              rows={2}
              value={profile.whatBuiltProudOf}
              onChange={(e) => setProfile({ ...profile, whatBuiltProudOf: e.target.value })}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Default Tone</label>
              <select
                value={profile.defaultTone}
                onChange={(e) => setProfile({ ...profile, defaultTone: e.target.value })}
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 font-mono text-xs"
              >
                <option value="crisp">Crisp</option>
                <option value="warm">Warm</option>
                <option value="builder">Builder</option>
                <option value="research">Research</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">GitHub URL</label>
              <input
                value={profile.githubUrl}
                onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
                className="w-full border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Email Signature</label>
            <textarea
              rows={3}
              value={profile.signature}
              onChange={(e) => setProfile({ ...profile, signature: e.target.value })}
              className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>

        <div className="lg:col-span-7 border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
              4. The 5 Spikes (Top Proof Points)
            </h2>
            <button
              type="button"
              onClick={() =>
                setProfile((p) => ({
                  ...p,
                  spikes: [...(p.spikes || []), { text: '', tags: ['ownership'], pinned: true }].slice(0, 6),
                }))
              }
              className="font-mono text-xs underline hover:text-[var(--proof-red)]"
            >
              + Add Spike
            </button>
          </div>
          <div className="space-y-3">
            {(profile.spikes || []).map((sp, idx) => (
              <div key={idx} className="border border-[var(--rule)] bg-[var(--paper-2)]/40 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-[var(--proof-red)]">
                      #{idx + 1}
                    </span>
                    {(sp.tags || []).map((t) => (
                      <Chip key={t}>{t}</Chip>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...profile.spikes];
                        next[idx] = { ...sp, pinned: !sp.pinned };
                        setProfile({ ...profile, spikes: next });
                      }}
                      className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                        sp.pinned ? 'text-[var(--proof-red)] font-semibold' : 'text-[var(--ink-2)]'
                      }`}
                    >
                      <Pin className="h-3 w-3" strokeWidth={1.5} />
                      {sp.pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          spikes: profile.spikes.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Delete spike"
                      className="text-[var(--ink-2)] hover:text-[var(--proof-red)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={sp.text}
                  onChange={(e) => {
                    const next = [...profile.spikes];
                    next[idx] = { ...sp, text: e.target.value };
                    setProfile({ ...profile, spikes: next });
                  }}
                  className="w-full border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1.5 text-sm"
                />
              </div>
            ))}
            {(profile.spikes || []).length === 0 && (
              <p className="text-xs text-[var(--ink-2)]">
                Nothing on file yet. Upload a PDF resume or load the demo persona to populate your 5 Spikes.
              </p>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
