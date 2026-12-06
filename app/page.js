import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import SampleAnnotatedEmail from '@/components/SampleAnnotatedEmail';

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--rule)] bg-[var(--paper)] px-6 sm:px-10 py-4">
        <div className="max-w-[1160px] mx-auto flex items-center justify-between">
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
            <Link
              href="/desk"
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-1.5 text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
            >
              Open Workspace <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-6 sm:px-10 py-12 space-y-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--proof-red)]">
              FOR INDIAN ENGINEERING CANDIDATES
            </p>
            <h1 className="mt-2 font-serif text-5xl sm:text-6xl leading-[1.03] text-[var(--ink)]">
              Cold outreach to Indian founders,{' '}
              <em className="italic text-[var(--proof-red)]">footnoted</em> to the source.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-[var(--ink-2)] leading-relaxed">
              Match your CV against 60 verified Indian startups and 110 founders. Every
              personalised claim carries a clickable source URL; unverified guesses are never
              used.
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
            <Link
              href="/profile"
              className="inline-flex items-center justify-center gap-2 border border-[var(--ink)] bg-[var(--ink)] px-5 py-3 font-mono text-xs uppercase tracking-wider text-[var(--paper)] hover:bg-[var(--proof-red)] hover:border-[var(--proof-red)] transition-colors"
            >
              Upload CV or Load Demo <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
            <Link
              href="/discover"
              className="inline-flex items-center justify-center gap-2 border border-[var(--rule)] bg-[var(--paper-2)] px-5 py-3 font-mono text-xs uppercase tracking-wider text-[var(--ink)] hover:border-[var(--ink)]"
            >
              Browse 110 Founders
            </Link>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
              LIVE ANNOTATED SPECIMEN
            </p>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--verified)]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
              Test-send safety: routes only to owner
            </span>
          </div>
          <SampleAnnotatedEmail />
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[var(--rule)] pt-8">
          <div>
            <p className="font-serif text-4xl text-[var(--ink)]">60</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
              Curated Indian Startups
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl text-[var(--ink)]">110</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
              Verified Founders
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl text-[var(--ink)]">77.3%</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
              Structured Edu / Work
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl text-[var(--ink)]">100%</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
              Sourced Facts (0 Invented)
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--rule)] bg-[var(--paper-2)] px-6 sm:px-10 py-4">
        <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-[var(--ink-2)]">
          <span>Footnote — Built for Proofr</span>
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
