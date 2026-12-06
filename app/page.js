import { Suspense } from 'react';
import Link from 'next/link';
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';
import { ArrowRight, ShieldCheck, Upload, Compass, BookOpen, FileText, FolderKanban } from 'lucide-react';
import SampleAnnotatedEmail from '@/components/SampleAnnotatedEmail';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

const STEPS = [
  {
    num: '01',
    title: 'Add your background',
    desc: 'Sign in and upload your PDF resume. Gemini Vision extracts your college, internships, skills, and top 5 Spikes.',
    icon: Upload,
  },
  {
    num: '02',
    title: 'Find the right founders',
    desc: 'Rank 110 founders across 60 Indian startups by what you share in common—alumni, past companies, stack, and hooks.',
    icon: Compass,
  },
  {
    num: '03',
    title: 'Inspect the dossier',
    desc: 'Review every founder fact linked to its public URL, dated 18-month launches, open roles, and email confidence ladder.',
    icon: BookOpen,
  },
  {
    num: '04',
    title: 'Review & test send',
    desc: 'Draft short (<120-word) emails where every personal claim carries a source footnote. Test send safely to yourself.',
    icon: FileText,
  },
  {
    num: '05',
    title: 'Track outreach',
    desc: 'Move conversations from Drafted to Replied and Chat booked, with day 3, 7, and 14 follow-up drafts queued.',
    icon: FolderKanban,
  },
];

export default async function LandingPage() {
  const ctx = await getPageContext();
  const profile = ctx.workspace ? await ctx.repo.getProfile(ctx.workspace.id) : null;
  const hasSession = Boolean(ctx.workspace && profile?.name);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Editorial Top Nav (NO resume upload before sign in) */}
      <header className="border-b border-[var(--rule)] bg-[var(--paper)] px-6 sm:px-10 py-4">
        <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-2xl tracking-tight text-[var(--ink)]">Footnote</span>
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
              Outreach with receipts
            </span>
          </div>
          <nav className="flex items-center gap-4 sm:gap-6 font-mono text-xs">
            <Link href="/method" className="text-[var(--ink-2)] hover:text-[var(--ink)]">
              Method
            </Link>
            <Link href="/data-room" className="text-[var(--ink-2)] hover:text-[var(--ink)]">
              Data Room
            </Link>

            {ctx.hasClerk ? (
              <Suspense fallback={null}>
                <Show when="signed-out">
                  <SignInButton mode="redirect">
                    <button type="button" className="text-[var(--ink)] hover:text-[var(--proof-red)]">
                      Sign in
                    </button>
                  </SignInButton>
                  <SignUpButton mode="redirect">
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

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-6 sm:px-10 py-12 sm:py-16 space-y-16">
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end border-b border-[var(--rule)] pb-12">
          <div className="lg:col-span-8 space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--proof-red)]">
              FOR STUDENTS TARGETING INDIAN STARTUPS
            </p>
            <h1 className="font-serif text-5xl sm:text-6xl leading-[1.03] text-[var(--ink)]">
              Cold outreach to Indian founders,{' '}
              <em className="italic text-[var(--proof-red)]">footnoted</em> to the source.
            </h1>
            <p className="max-w-2xl text-base sm:text-lg text-[var(--ink-2)] leading-relaxed">
              Sign in, upload your resume, and get ranked against 110 founders across 60 Indian
              startups. Every match reason and email line is backed by a verified public URL—never
              invented.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              {ctx.hasClerk ? (
                <Suspense fallback={null}>
                  <Show when="signed-out">
                    <SignUpButton mode="redirect">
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
              <Link
                href="/method"
                className="inline-flex items-center gap-2 border border-[var(--rule)] bg-[var(--paper-2)] px-5 py-3 font-mono text-xs uppercase tracking-wider text-[var(--ink)] hover:border-[var(--ink)]"
              >
                Read Verification Method
              </Link>
            </div>
          </div>

          <div className="lg:col-span-4 border border-[var(--rule)] bg-[var(--paper-2)]/50 p-5 space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              DATASET SNAPSHOT
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">60</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Indian Startups</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">110</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Verified Founders</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">77.3%</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Edu / Work Facts</p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[var(--ink)]">100%</p>
                <p className="font-mono text-[10px] uppercase text-[var(--ink-2)]">Sourced URLs</p>
              </div>
            </div>
          </div>
        </section>

        {/* 5-Step Mapped Workflow Strip */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              THE 5-STEP WORKFLOW
            </p>
            <span className="font-mono text-xs text-[var(--ink-2)]">
              Sign in required before uploading your resume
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
                  <h2 className="font-semibold text-sm text-[var(--ink)]">{st.title}</h2>
                  <p className="text-xs text-[var(--ink-2)] leading-relaxed">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Annotated Specimen */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              LIVE ANNOTATED SPECIMEN · CLICK ANY HIGHLIGHTED RECEIPT
            </p>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--verified)]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
              Test sends route exclusively to owner
            </span>
          </div>
          <SampleAnnotatedEmail />
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] bg-[var(--paper-2)] px-6 sm:px-10 py-4">
        <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-[var(--ink-2)]">
          <span>Footnote — Outreach with receipts</span>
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
