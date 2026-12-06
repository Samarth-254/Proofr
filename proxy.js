import { NextResponse } from 'next/server';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { isClerkServerActive } from './lib/auth/clerk-config.js';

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

const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export default function proxy(req, event) {
  if (!isClerkServerActive()) {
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
