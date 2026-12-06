import { Suspense } from 'react';
import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';

export const dynamic = 'force-dynamic';

export default function SignUpPage() {
  const hasClerk = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <Link href="/" className="font-serif text-3xl text-[var(--ink)]">
          Footnote
        </Link>
        <p className="mt-1 font-mono text-xs uppercase tracking-widest text-[var(--ink-2)]">
          Create an account to start Step 1 · Resume Upload
        </p>
      </div>

      {hasClerk ? (
        <Suspense fallback={<div className="font-mono text-xs">Loading sign-up…</div>}>
          <SignUp fallbackRedirectUrl="/profile" signInUrl="/sign-in" />
        </Suspense>
      ) : (
        <div className="max-w-md border border-[var(--ink)] bg-[var(--paper)] p-6 space-y-3 text-xs">
          <p className="font-mono font-semibold text-[var(--proof-red)] uppercase">
            Clerk Keys Needed in .env.local
          </p>
          <p className="text-[var(--ink-2)] leading-relaxed">
            Link Clerk app <code>app_3N6taliamMo7Va4JaYYyD5yW0Kf</code> in your terminal or paste{' '}
            <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code> into{' '}
            <code>.env.local</code>, then restart the server.
          </p>
          <Link href="/" className="inline-block font-mono underline">
            ← Back to Landing
          </Link>
        </div>
      )}
    </div>
  );
}
