import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';
import {
  ArrowRight,
  ShieldCheck,
  Upload,
  Compass,
  BookOpen,
  FileText,
  FolderKanban,
  Lock,
  Check,
  X,
} from 'lucide-react';
import SampleAnnotatedEmail from '@/components/SampleAnnotatedEmail';
import { Chip, EvidenceLadder, ProofStamp } from '@/components/ui/ManuscriptPrimitives';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

const STEPS = [
  {
    num: '01',
    title: 'Add your background',
    desc: 'Sign in and upload your PDF resume. Footnote extracts your college, internships, skills, and top 5 Spikes.',
    icon: Upload,
  },
  {
    num: '02',
    title: 'Find the right founders',
    desc: 'Rank 110 founders across 60 Indian startups by alumni overlap, past companies, tech stack, and entry-level hiring.',
    icon: Compass,
  },
  {
    num: '03',
    title: 'Inspect the dossier',
    desc: 'Review every founder fact linked to its public URL, dated 18-month hooks, open roles, and email confidence ladder.',
    icon: BookOpen,
  },
  {
    num: '04',
    title: 'Review & test send',
    desc: 'Generate tailored <120-word drafts where every claim cites a numbered receipt. Send safe test emails to yourself.',
    icon: FileText,
  },
  {
    num: '05',
    title: 'Track outreach',
    desc: 'Move conversations from Drafted to Replied and Chat booked, with day 3, 7, and 14 follow-up drafts queued.',
    icon: FolderKanban,
  },
];

const COMPARISON_ROWS = [
  {
    dimension: 'Personalization',
    generic: 'Invents generic praise ("Loved your Series B!") with no source.',
    footnote: 'Every claim carries a numbered footnote [1] linked to a verified public URL.',
  },
  {
    dimension: 'Email Verification',
    generic: 'Claims "99% verified" even on catch-all Google Workspace domains.',
    footnote: 'Marks catch-all domains UNVERIFIABLE; calibrates against 10/11 non-catch-all controls.',
  },
  {
    dimension: 'CV Matching',
    generic: 'Opaque black-box score or brittle keyword filter.',
    footnote: 'Deterministic 8-dimension score explaining exact college, internship & stack overlap.',
  },
  {
    dimension: 'Sending Safety',
    generic: 'One misclick emails real founders from a half-baked template.',
    footnote: 'Server-side guardrail routes test sends strictly to owner; follow-ups never auto-send.',
  },
];

const FAQS = [
  {
    q: 'How is Footnote different from Mapped (mpped.com)?',
    a: 'Mapped targets investment banking recruiting; Footnote is built for engineering candidates targeting Indian startups (seed to growth), adding clickable source footnotes on every claim and an honest email evidence ladder.',
  },
  {
    q: 'How is my resume parsed and stored?',
    a: 'After you sign in, your PDF (<5 MB) is stored privately on the server and parsed with structured schema extraction to capture real employers, college, skills, and 5 proof-of-work Spikes.',
  },
  {
    q: 'Can this accidentally email a real founder?',
    a: 'No. The Brevo route enforces process.env.TEST_RECIPIENT_EMAIL server-side—any client-supplied recipient field is ignored, and rate limits cap test sends at 5/workspace/hour.',
  },
  {
    q: 'Why are ~51.8% of emails marked UNVERIFIABLE?',
    a: 'In our 60-domain audit, 40/54 Google Workspace domains accepted random probes (catch-all). Rather than guessing, Footnote surfaces that uncertainty honestly and pairs it with public contact channels.',
  },
];

export default async function LandingPage() {
  const ctx = await getPageContext();
  const [profile, startups, founders, evidenceMap] = await Promise.all([
    ctx.workspace ? ctx.repo.getProfile(ctx.workspace.id) : null,
    ctx.repo.getStartups(),
    ctx.repo.getFounders(),
    ctx.repo.getEmailEvidenceMap(),
  ]);

  const hasSession = Boolean(ctx.workspace && profile?.name);

  // If the user is already signed in with Clerk, go straight to Step 1 (/profile) or Step 2 (/discover)
  if (ctx.hasClerk && ctx.workspace) {
    redirect(hasSession ? '/discover' : '/profile');
  }

  // Pick 6 diverse startups across sectors/cities for the live preview strip
  const previewStartups = [];
  const seenSectors = new Set();
  for (const s of startups) {
    if (!seenSectors.has(s.sector) || previewStartups.length < 6) {
      if (previewStartups.length < 6 && (!seenSectors.has(s.sector) || startups.indexOf(s) > 10)) {
        seenSectors.add(s.sector);
        const f = founders.find((fd) => fd.startupId === s.id);
        const ev = f ? evidenceMap[f.id] : null;
        previewStartups.push({ startup: s, founder: f, evidence: ev });
      }
    }
    if (previewStartups.length >= 6) break;
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--rule)] bg-[var(--paper)]/95 backdrop-blur-sm px-6 sm:px-10 py-3.5">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-2xl tracking-tight text-[var(--ink)]">Footnote</span>
            <span className="hidden md:inline font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
              Outreach with receipts
            </span>
          </div>

          <nav className="flex items-center gap-4 sm:gap-6 font-mono text-xs">
            <a href="#workflow" className="hidden md:inline text-[var(--ink-2)] hover:text-[var(--ink)]">
              Workflow
            </a>
            <a href="#startups" className="hidden md:inline text-[var(--ink-2)] hover:text-[var(--ink)]">
              Startups
            </a>
            <a href="#evidence" className="hidden md:inline text-[var(--ink-2)] hover:text-[var(--ink)]">
              Evidence
            </a>
            <Link href="/method" className="text-[var(--ink-2)] hover:text-[var(--ink)]">
              Method
            </Link>
            <Link href="/data-room" className="hidden sm:inline text-[var(--ink-2)] hover:text-[var(--ink)]">
              Data Room
            </Link>

            {ctx.hasClerk ? (
              <Suspense fallback={null}>
                <Show when="signed-out">
                  <SignInButton mode="redirect" forceRedirectUrl="/profile">
                    <button type="button" className="text-[var(--ink)] hover:text-[var(--proof-red)]">
                      Sign in
                    </button>
                  </SignInButton>
                  <SignUpButton mode="redirect" forceRedirectUrl="/profile">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                    >
                      Get Started <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <Link
                    href={hasSession ? '/discover' : '/profile'}
                    className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                  >
                    {hasSession ? 'Open Workspace' : 'Step 1: Upload Resume'}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                  <UserButton />
                </Show>
              </Suspense>
            ) : (
              <>
                <Link href="/sign-in" className="text-[var(--ink)] hover:text-[var(--proof-red)]">
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                >
                  Get Started <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 sm:px-10 py-10 sm:py-14 space-y-20">
        {/* 1. Split Editorial Hero + Live Annotated Specimen */}
        <section className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--proof-red)]">
                FOR STUDENTS TARGETING INDIAN STARTUPS
              </p>
              <h1 className="font-serif text-5xl sm:text-6xl leading-[1.03] text-[var(--ink)]">
                Cold outreach to Indian founders,{' '}
                <em className="italic text-[var(--proof-red)]">footnoted</em> to the source.
              </h1>
              <p className="max-w-2xl text-base sm:text-lg text-[var(--ink-2)] leading-relaxed">
                Sign in, upload your PDF resume, and rank 110 founders across 60 Indian startups by
                what you share in common. Every claim in every email cites a verified public URL.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                {ctx.hasClerk ? (
                  <Suspense fallback={null}>
                    <Show when="signed-out">
                      <SignUpButton mode="redirect" forceRedirectUrl="/profile">
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-6 py-3 font-mono text-xs uppercase tracking-wider text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                        >
                          Sign up to Start <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </SignUpButton>
                    </Show>
                    <Show when="signed-in">
                      <Link
                        href={hasSession ? '/discover' : '/profile'}
                        className="inline-flex items-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-6 py-3 font-mono text-xs uppercase tracking-wider text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                      >
                        {hasSession ? 'Continue to Ranked Founders' : 'Go to Step 1: Upload Resume'}
                        <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                      </Link>
                    </Show>
                  </Suspense>
                ) : (
                  <Link
                    href="/sign-up"
                    className="inline-flex items-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-6 py-3 font-mono text-xs uppercase tracking-wider text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
                  >
                    Sign up to Start <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                )}
                <a
                  href="#sample"
                  className="inline-flex items-center gap-2 border border-[var(--rule)] bg-[var(--paper-2)] px-5 py-3 font-mono text-xs uppercase tracking-wider text-[var(--ink)] hover:border-[var(--ink)]"
                >
                  Inspect Annotated Sample
                </a>
              </div>
            </div>

            <div className="lg:col-span-4 border border-[var(--rule)] bg-[var(--paper-2)]/50 p-5 grid grid-cols-2 gap-4">
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">{startups.length}</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Indian Startups</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">{founders.length}</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Verified Founders</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">77.3%</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Edu / Work Facts</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">0</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Invented Claims</p>
              </div>
            </div>
          </div>

          <div id="sample" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
                LIVE ANNOTATED SPECIMEN · CLICK ANY HIGHLIGHTED RECEIPT
              </p>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--verified)]">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                Test sends route strictly to owner
              </span>
            </div>
            <SampleAnnotatedEmail />
          </div>
        </section>

        {/* 2. Why Generic AI Outreach Fails (Comparison Ledger) */}
        <section className="space-y-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
              THE DIFFERENCE
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[var(--ink)]">
              Why generic AI cold emails <em className="italic text-[var(--proof-red)]">fail</em>
            </h2>
          </div>
          <div className="overflow-x-auto border border-[var(--rule)] bg-[var(--paper)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] bg-[var(--paper-2)]/60 font-mono text-[11px] uppercase text-[var(--ink-2)]">
                  <th className="p-4 w-44">Dimension</th>
                  <th className="p-4">Generic AI Tool</th>
                  <th className="p-4 text-[var(--ink)]">Footnote (Outreach with Receipts)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {COMPARISON_ROWS.map((r) => (
                  <tr key={r.dimension}>
                    <td className="p-4 font-mono text-xs font-semibold text-[var(--ink)]">{r.dimension}</td>
                    <td className="p-4 text-xs text-[var(--ink-2)]">
                      <span className="inline-flex items-start gap-2">
                        <X className="h-4 w-4 text-[var(--proof-red)] shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span>{r.generic}</span>
                      </span>
                    </td>
                    <td className="p-4 text-xs text-[var(--ink)] bg-[var(--paper-2)]/20">
                      <span className="inline-flex items-start gap-2">
                        <Check className="h-4 w-4 text-[var(--verified)] shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span>{r.footnote}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. The 5-Step Mapped Workflow */}
        <section id="workflow" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
                END-TO-END FLOW
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[var(--ink)]">
                Five steps from <em className="italic text-[var(--proof-red)]">resume</em> to reply
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--ink-2)]">
              Sign in required before uploading your CV
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-[var(--rule)] bg-[var(--paper)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)]">
            {STEPS.map((st) => {
              const Icon = st.icon;
              return (
                <div key={st.num} className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-2xl text-[var(--proof-red)]">{st.num}</span>
                    <Icon className="h-4 w-4 text-[var(--ink-2)]" strokeWidth={1.5} />
                  </div>
                  <h3 className="font-semibold text-sm text-[var(--ink)]">{st.title}</h3>
                  <p className="text-xs text-[var(--ink-2)] leading-relaxed">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Live Sample of Curated Indian Startups */}
        <section id="startups" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
                CURATED INDIAN STARTUP POOL
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[var(--ink)]">
                Preview 6 of {startups.length} sourced <em className="italic text-[var(--proof-red)]">startups</em>
              </h2>
            </div>
            <Link href="/data-room" className="font-mono text-xs underline hover:text-[var(--proof-red)]">
              Inspect sourcing rules &amp; rejections →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {previewStartups.map(({ startup, founder, evidence }) => (
              <div key={startup.id} className="border border-[var(--rule)] bg-[var(--paper)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-2xl text-[var(--ink)]">{startup.name}</span>
                    <ProofStamp outcome={evidence?.outcome || 'unknown'} />
                  </div>
                  <p className="font-mono text-[11px] text-[var(--ink-2)]">
                    {founder?.name || 'Founder'} · {startup.city} · {startup.stage}
                  </p>
                  <p className="text-xs text-[var(--ink)] leading-relaxed">
                    {startup.whatTheyBuild?.text}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-3">
                  <div className="flex gap-1.5">
                    <Chip>{startup.sector}</Chip>
                    {startup.entryLevelFriendly?.flag && <Chip tone="verified">Entry-level</Chip>}
                  </div>
                  <span className="font-mono text-[10px] text-[var(--ink-2)]">
                    {evidence?.maskedEmail || `—@${startup.domain}`}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="border border-[var(--ink)] bg-[var(--paper-2)]/50 p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-xs text-[var(--ink)]">
              <Lock className="h-3.5 w-3.5 text-[var(--proof-red)]" strokeWidth={1.5} />
              Sign in and upload your resume to rank all {founders.length} founders against your background.
            </span>
            <Link
              href={hasSession ? '/discover' : '/sign-up'}
              className="border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)]"
            >
              {hasSession ? 'Open Full Ledger →' : 'Sign up to Unlock →'}
            </Link>
          </div>
        </section>

        {/* 5. Honest Email Verification & Evidence Ladder */}
        <section id="evidence" className="grid grid-cols-1 lg:grid-cols-12 gap-8 border border-[var(--rule)] bg-[var(--paper)] p-6 sm:p-8">
          <div className="lg:col-span-6 space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
              NO FAKE DELIVERABILITY SCORES
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[var(--ink)]">
              The email <em className="italic text-[var(--proof-red)]">evidence</em> ladder
            </h2>
            <p className="text-sm text-[var(--ink-2)] leading-relaxed">
              We probe DNS (MX, SPF, DMARC), check official pages for published employee patterns,
              and run polite read-only SMTP handshakes where port 25 is open—calibrated with
              positive and negative controls.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1 font-mono text-xs">
              <div className="border border-[var(--rule)] bg-[var(--paper-2)]/40 p-3">
                <p className="text-lg font-semibold text-[var(--ink)]">10 / 11</p>
                <p className="text-[11px] text-[var(--ink-2)]">Non-catch-all positive controls</p>
              </div>
              <div className="border border-[var(--rule)] bg-[var(--paper-2)]/40 p-3">
                <p className="text-lg font-semibold text-[var(--ink)]">$0 API</p>
                <p className="text-[11px] text-[var(--ink-2)]">In-house DNS + SMTP pipeline</p>
              </div>
            </div>
            <Link href="/method" className="inline-block font-mono text-xs underline hover:text-[var(--proof-red)]">
              Try the live read-only DNS checker in /method →
            </Link>
          </div>
          <div className="lg:col-span-6 border-t lg:border-t-0 lg:border-l border-[var(--rule)] pt-6 lg:pt-0 lg:pl-8">
            <EvidenceLadder activeLevel="smtp_accepted_non_catchall" />
          </div>
        </section>

        {/* 6. FAQ */}
        <section id="faq" className="space-y-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
            QUESTIONS &amp; SAFEGUARDS
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FAQS.map((item) => (
              <div key={item.q} className="border border-[var(--rule)] bg-[var(--paper)] p-5 space-y-2">
                <h3 className="font-serif text-xl text-[var(--ink)]">{item.q}</h3>
                <p className="text-xs text-[var(--ink-2)] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] bg-[var(--paper-2)] px-6 sm:px-10 py-5">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-[var(--ink-2)]">
          <span>Footnote — Outreach with receipts · 60 Startups · 110 Founders</span>
          <div className="flex items-center gap-4">
            <Link href="/method" className="hover:text-[var(--ink)]">/method</Link>
            <Link href="/data-room" className="hover:text-[var(--ink)]">/data-room</Link>
            <Link href="/privacy" className="hover:text-[var(--ink)]">/privacy</Link>
            <Link href="/remove" className="hover:text-[var(--ink)]">/remove</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
