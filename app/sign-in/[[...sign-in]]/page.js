import { Suspense } from 'react';
import Link from 'next/link';
import { SignIn } from '@clerk/nextjs';

export const dynamic = 'force-dynamic';

export default function SignInPage() {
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
          Sign in to access Step 1 · Resume Upload
        </p>
      </div>

      {hasClerk ? (
        <Suspense fallback={<div className="font-mono text-xs">Loading sign-in…</div>}>
          <SignIn fallbackRedirectUrl="/profile" signUpUrl="/sign-up" />
        </Suspense>
      ) : (
        <div className="max-w-md border border-[var(--ink)] bg-[var(--paper)] p-6 space-y-3 text-xs">
          <p className="font-mono font-semibold text-[var(--proof-red)] uppercase">
            Clerk Keys Needed in .env.local
          </p>
          <p className="text-[var(--ink-2)] leading-relaxed">
            Run these commands in your terminal to link Clerk app{' '}
            <code>app_3N6taliamMo7Va4JaYYyD5yW0Kf</code> and pull your development keys, or paste{' '}
            <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code> into{' '}
            <code>.env.local</code>:
          </p>
          <pre className="bg-[var(--paper-2)] p-3 font-mono text-[11px] overflow-x-auto">
{`npx -y clerk@latest auth login
npx -y clerk@latest link --app app_3N6taliamMo7Va4JaYYyD5yW0Kf
npx -y clerk@latest env pull`}
          </pre>
          <Link href="/" className="inline-block font-mono underline">
            ← Back to Landing
          </Link>
        </div>
      )}
    </div>
  );
}
