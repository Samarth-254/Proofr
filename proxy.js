import { NextResponse } from 'next/server';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isProtectedRoute = createRouteMatcher([
  '/profile(.*)',
  '/discover(.*)',
  '/dossier(.*)',
  '/drafts(.*)',
  '/outreach(.*)',
  '/desk(.*)',
  '/lists(.*)',
  '/follow-ups(.*)',
  '/analytics(.*)',
  '/settings(.*)',
  '/api/profile(.*)',
  '/api/discover(.*)',
  '/api/drafts(.*)',
  '/api/lists(.*)',
  '/api/pipeline(.*)',
  '/api/followups(.*)',
  '/api/send-test(.*)',
  '/api/cv-upload(.*)',
  '/api/export(.*)',
  '/api/workspace(.*)',
]);

const hasClerkKeys = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
);

const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export default function proxy(req, event) {
  if (!hasClerkKeys) {
    return NextResponse.next();
  }
  return clerkHandler(req, event);
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mjs)).*)',
    '/(api|trpc)(.*)',
  ],
};
