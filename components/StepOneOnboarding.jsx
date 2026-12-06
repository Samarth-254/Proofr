'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Sparkles, Upload, FileCheck2, Loader2 } from 'lucide-react';
import { parseCvText, DEMO_PERSONA } from '@/lib/services/cv-parser';
import { Chip } from './ui/ManuscriptPrimitives';

const PARSE_STAGES = [
  'Uploading & storing PDF on server…',
  'Extracting education, internships & skills…',
  'Ranking your top 5 proof-of-work Spikes…',
];

export default function StepOneOnboarding({ initialProfile }) {
  const router = useRouter();
  const [stepPhase, setStepPhase] = useState(initialProfile?.name ? 'review' : 'upload');
  const [profile, setProfile] = useState(
    initialProfile?.name
      ? initialProfile
      : {
          name: '',
          college: '',
          graduationYear: '2027',
          pastCompanies: [],
          skills: [],
          targetSectors: ['AI', 'Devtools', 'Fintech'],
          targetCities: ['Bengaluru', 'Delhi-NCR'],
          targetStages: ['Seed', 'Series A'],
          whySmallStartups: '',
          whatBuiltProudOf: '',
          lookingForRole: '',
          githubUrl: '',
          portfolioUrl: '',
          defaultTone: 'crisp',
          signature: '',
          followupCadence: [3, 7, 14],
          spikes: [],
        }
  );
  const [whatWeRead, setWhatWeRead] = useState([]);
  const [storedFile, setStoredFile] = useState(null);
  const [selectedFileInfo, setSelectedFileInfo] = useState(null);
  const [parseStageIdx, setParseStageIdx] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function processPdfFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Please select a PDF file (.pdf).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('PDF must be under 5 MB.');
      return;
    }
    setSelectedFileInfo({ name: file.name, kb: Math.max(1, Math.round(file.size / 1024)) });
    setParseStageIdx(0);
    setParsing(true);
    setError(null);

    const stageTimer = setInterval(() => {
      setParseStageIdx((idx) => (idx < PARSE_STAGES.length - 1 ? idx + 1 : idx));
    }, 1400);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const upRes = await fetch('/api/cv-upload', { method: 'POST', body: fd });
      const upData = upRes.ok ? await upRes.json() : null;
      if (upData?.stored) setStoredFile(upData.fileName);

      let parsed = upData?.parsed || null;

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
        parsed = { ...heuristic, college: heuristic.education[0] || '' };
      }

      setWhatWeRead(parsed.whatWeRead || []);
      setProfile((prev) => ({
        ...prev,
        name: parsed.name || prev.name,
        college: parsed.college || prev.college,
        graduationYear: parsed.graduationYear || prev.graduationYear,
        pastCompanies: parsed.pastCompanies || [],
        skills: parsed.skills || [],
        lookingForRole: parsed.lookingForRole || 'Software Engineering Intern / New Grad',
        whatBuiltProudOf: parsed.whatBuiltProudOf || '',
        whySmallStartups: parsed.whySmallStartups || '',
        githubUrl: parsed.githubUrl || '',
        portfolioUrl: parsed.portfolioUrl || '',
        spikes: parsed.spikes || [],
        signature: parsed.name
          ? `Best,\n${parsed.name}${parsed.college ? `\n${parsed.college}` : ''}`
          : '',
      }));
      setStepPhase('review');
    } catch (err) {
      setError(`Could not parse PDF: ${err.message}`);
    } finally {
      clearInterval(stageTimer);
      setParsing(false);
    }
  }

  function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (file) processPdfFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processPdfFile(file);
  }

  function loadDemo() {
    setProfile(DEMO_PERSONA);
    setWhatWeRead([
      { field: 'College', value: DEMO_PERSONA.college, snippet: 'B.Tech CS, NSUT Delhi (2026)' },
      { field: 'Past Internships', value: DEMO_PERSONA.pastCompanies.join(', '), snippet: 'Razorpay, Postman' },
      { field: 'Top Skills', value: DEMO_PERSONA.skills.join(', '), snippet: DEMO_PERSONA.skills.join(', ') },
    ]);
    setStepPhase('review');
  }

  async function confirmAndContinue(e) {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile');
      router.push('/discover');
      router.refresh();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (stepPhase === 'upload') {
    return (
      <div className="border border-[var(--ink)] bg-[var(--paper)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
              STEP 1 OF 5 · ADD YOUR BACKGROUND
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[var(--ink)]">
              Upload your resume to <em className="italic text-[var(--proof-red)]">begin</em>
            </h2>
          </div>
          <Chip>Step 1 · PDF Parser</Chip>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragOver
              ? 'border-[var(--proof-red)] bg-[var(--highlight)]/25'
              : 'border-[var(--ink-2)] bg-[var(--paper-2)]/50 hover:bg-[var(--paper-2)]'
          }`}
        >
          {parsing ? (
            <div className="w-full max-w-md space-y-4">
              <div className="flex items-center justify-center gap-2.5">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--proof-red)]" strokeWidth={1.75} />
                <span className="font-serif text-2xl text-[var(--ink)]">
                  Parsing {selectedFileInfo?.name || 'resume.pdf'}…
                </span>
              </div>
              {selectedFileInfo && (
                <p className="font-mono text-[11px] text-[var(--ink-2)]">
                  {selectedFileInfo.name} · {selectedFileInfo.kb} KB
                </p>
              )}
              <div className="space-y-1.5 text-left border border-[var(--rule)] bg-[var(--paper)] p-3.5 font-mono text-xs">
                {PARSE_STAGES.map((stage, idx) => (
                  <div
                    key={stage}
                    className={`flex items-center gap-2 ${
                      idx < parseStageIdx
                        ? 'text-[var(--verified)]'
                        : idx === parseStageIdx
                          ? 'text-[var(--ink)] font-semibold'
                          : 'text-[var(--ink-2)]/50'
                    }`}
                  >
                    <span>{idx < parseStageIdx ? '✓' : idx === parseStageIdx ? '›' : '·'}</span>
                    <span>{stage}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="h-7 animate-pulse bg-[var(--paper)] border border-[var(--rule)]/50" />
                <div className="h-7 animate-pulse bg-[var(--paper)] border border-[var(--rule)]/50" />
                <div className="col-span-2 h-12 animate-pulse bg-[var(--paper)] border border-[var(--rule)]/50" />
              </div>
            </div>
          ) : (
            <>
              <Upload className="h-7 w-7 text-[var(--proof-red)] mb-3" strokeWidth={1.5} />
              <span className="font-serif text-2xl text-[var(--ink)]">
                Drop your PDF resume here, or click to upload
              </span>
              <span className="mt-1.5 font-mono text-xs text-[var(--ink-2)]">
                PDF under 5 MB · Extracts education, internships, skills &amp; top 5 Spikes
              </span>
              <span className="mt-4 inline-flex items-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs uppercase tracking-wider text-[var(--paper)]">
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} /> Choose PDF File
              </span>
            </>
          )}
          <input
            type="file"
            accept="application/pdf"
            disabled={parsing}
            onChange={handlePdfUpload}
            className="hidden"
          />
        </label>

        {error && (
          <p className="border border-[var(--proof-red)] bg-[var(--proof-red)]/10 px-4 py-2 font-mono text-xs text-[var(--proof-red)]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--rule)]">
          <button
            type="button"
            onClick={loadDemo}
            className="inline-flex items-center gap-1.5 font-mono text-xs underline decoration-[var(--rule)] text-[var(--ink-2)] hover:text-[var(--ink)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--proof-red)]" strokeWidth={1.5} />
            Or try with demo candidate (Aarav Mehta)
          </button>
          <button
            type="button"
            onClick={() => setStepPhase('review')}
            className="font-mono text-xs text-[var(--ink-2)] hover:text-[var(--ink)]"
          >
            Enter manually →
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={confirmAndContinue} className="border border-[var(--ink)] bg-[var(--paper)] p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--verified)]">
            STEP 1 · CONFIRM EXTRACTED FACTS
          </p>
          <h2 className="mt-1 font-serif text-3xl text-[var(--ink)]">
            What we read from your <em className="italic text-[var(--proof-red)]">resume</em>
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {storedFile && (
            <a
              href="/api/cv-upload"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 border border-[var(--rule)] bg-[var(--paper-2)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ink)]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[var(--verified)]" strokeWidth={1.5} />
              {storedFile}
            </a>
          )}
          <button
            type="button"
            onClick={() => setStepPhase('upload')}
            className="font-mono text-xs underline text-[var(--ink-2)] hover:text-[var(--ink)]"
          >
            Re-upload PDF
          </button>
        </div>
      </div>

      {error && (
        <p className="border border-[var(--proof-red)] bg-[var(--proof-red)]/10 px-4 py-2 font-mono text-xs text-[var(--proof-red)]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Full Name</label>
          <input
            required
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
            className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Past Companies / Internships</label>
          <input
            value={(profile.pastCompanies || []).join(', ')}
            onChange={(e) =>
              setProfile({
                ...profile,
                pastCompanies: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
              })
            }
            className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Target Role</label>
          <input
            value={profile.lookingForRole}
            onChange={(e) => setProfile({ ...profile, lookingForRole: e.target.value })}
            className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2"
          />
        </div>
      </div>

      <div>
        <label className="block font-mono text-[11px] text-[var(--ink-2)] mb-1">Extracted Skills</label>
        <input
          value={(profile.skills || []).join(', ')}
          onChange={(e) =>
            setProfile({
              ...profile,
              skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
            })
          }
          className="w-full border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-sm"
        />
      </div>

      {whatWeRead.length > 0 && (
        <div className="border-t border-[var(--rule)] pt-4 space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
            SOURCE RECEIPTS FROM YOUR RESUME
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {whatWeRead.map((w, i) => (
              <div key={i} className="border-l-2 border-[var(--proof-red)] bg-[var(--paper-2)]/40 p-2.5 text-xs">
                <span className="font-mono text-[10px] uppercase text-[var(--ink-2)]">{w.field}: </span>
                <strong className="text-[var(--ink)]">{w.value}</strong>
                <p className="mt-0.5 font-mono text-[10px] text-[var(--ink-2)] truncate">“{w.snippet}”</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {(profile.spikes || []).length > 0 && (
        <div className="border-t border-[var(--rule)] pt-4 space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--ink-2)]">
            TOP PROOF POINTS (USED IN OUTREACH EMAILS)
          </p>
          <ul className="space-y-1.5 text-xs">
            {profile.spikes.slice(0, 5).map((sp, i) => (
              <li key={i} className="flex items-start gap-2 border border-[var(--rule)] bg-[var(--paper-2)]/30 p-2.5">
                <span className="font-mono font-semibold text-[var(--proof-red)]">#{i + 1}</span>
                <span className="text-[var(--ink)]">{sp.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-4">
        <span className="font-mono text-xs text-[var(--ink-2)]">
          Next: Rank 110 Indian startup founders against your background
        </span>
        <button
          type="submit"
          disabled={saving || parsing || !profile.name.trim()}
          className="inline-flex items-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-5 py-2.5 font-mono text-xs uppercase tracking-wider text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Check className="h-4 w-4" strokeWidth={1.5} />}
          {saving ? 'Saving & Ranking…' : 'Confirm & Find Founders'}
          {!saving && <ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
        </button>
      </div>
    </form>
  );
}
