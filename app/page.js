import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import SampleAnnotatedEmail from '@/components/SampleAnnotatedEmail';
import StepOneOnboarding from '@/components/StepOneOnboarding';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const ctx = await getPageContext();
  const initialProfile = ctx.workspace ? await ctx.repo.getProfile(ctx.workspace.id) : null;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--rule)] bg-[var(--paper)] px-6 sm:px-10 py-4">
        <div className="max-w-[1040px] mx-auto flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-2xl text-[var(--ink)]">Footnote</span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
              Outreach with receipts
            </span>
          </div>
          <nav className="flex items-center gap-5 font-mono text-xs">
            <Link href="/method" className="text-[var(--ink-2)] hover:text-[var(--ink)]">
              /method
            </Link>
            <Link href="/data-room" className="text-[var(--ink-2)] hover:text-[var(--ink)]">
              /data-room
            </Link>
            {initialProfile?.name && (
              <Link
                href="/discover"
                className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-1.5 text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
              >
                Step 2: Ranked Founders <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-6 sm:px-10 py-10 space-y-12">
        <section className="space-y-6">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
              INDIAN STARTUP OUTREACH · 5-STEP WORKFLOW
            </p>
            <h1 className="mt-2 font-serif text-4xl sm:text-5xl leading-[1.05] text-[var(--ink)]">
              Cold outreach to Indian founders,{' '}
              <em className="italic text-[var(--proof-red)]">footnoted</em> to the source.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[var(--ink-2)] leading-relaxed">
              Start by uploading your resume. We extract your background, rank 110 founders across
              60 Indian startups by what you share in common, and draft short emails cited to
              verified public sources.
            </p>
          </div>

          <StepOneOnboarding initialProfile={initialProfile} />
        </section>

        <section className="pt-4 border-t border-[var(--rule)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              HOW IT WORKS · ANNOTATED SPECIMEN
            </p>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--verified)]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
              Safety guardrail: test sends route only to owner
            </span>
          </div>
          <SampleAnnotatedEmail />
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] bg-[var(--paper-2)] px-6 sm:px-10 py-4">
        <div className="max-w-[1040px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-[var(--ink-2)]">
          <span>Footnote — 60 Indian Startups · 110 Verified Founders</span>
          <div className="flex items-center gap-4">
            <Link href="/method" className="hover:text-[var(--ink)]">/method</Link>
            <Link href="/privacy" className="hover:text-[var(--ink)]">/privacy</Link>
            <Link href="/remove" className="hover:text-[var(--ink)]">/remove</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
