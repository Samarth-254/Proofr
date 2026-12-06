'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Show, UserButton } from '@clerk/nextjs';
import { isClerkClientActive } from '@/lib/auth/clerk-config';
import {
  Bell,
  BookOpen,
  Compass,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  MailCheck,
  BarChart3,
  Database,
  Settings,
  Search,
  UserCheck,
  X,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    label: 'CORE WORKFLOW (5 STEPS)',
    items: [
      { href: '/profile', label: '1. Background', icon: UserCheck, shortcut: 'G P', step: 1 },
      { href: '/discover', label: '2. Find Founders', icon: Compass, shortcut: 'G F', step: 2 },
      { href: '/dossier', label: '3. Founder Profile', icon: BookOpen, shortcut: 'G O', step: 3 },
      { href: '/drafts', label: '4. Review & Send', icon: FileText, shortcut: 'G R', step: 4 },
      { href: '/outreach', label: '5. Track Outreach', icon: FolderKanban, shortcut: 'G U', step: 5 },
    ],
  },
  {
    label: 'BEYOND MAPPED & AUDIT',
    items: [
      { href: '/desk', label: 'Desk Overview', icon: LayoutDashboard, shortcut: 'G D' },
      { href: '/lists', label: 'Target Lists', icon: ListChecks, shortcut: 'G L' },
      { href: '/follow-ups', label: 'Follow-ups', icon: MailCheck, shortcut: 'G W' },
      { href: '/analytics', label: 'Analytics', icon: BarChart3, shortcut: 'G A' },
      { href: '/data-room', label: 'Data Room', icon: Database, shortcut: 'G M' },
      { href: '/settings', label: 'Settings', icon: Settings, shortcut: 'G S' },
    ],
  },
];

export default function AppShell({
  children,
  workspaceCode = 'FN-LOCAL',
  dbMode = 'local',
  degraded = false,
  dueFollowupsCount = 0,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let gPressedAt = 0;
    const shortcutMap = {
      d: '/desk',
      p: '/profile',
      f: '/discover',
      o: '/dossier',
      l: '/lists',
      r: '/drafts',
      u: '/outreach',
      w: '/follow-ups',
      a: '/analytics',
      m: '/data-room',
      s: '/settings',
    };

    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        return;
      }
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'g') {
        gPressedAt = Date.now();
        return;
      }
      if (Date.now() - gPressedAt < 900 && shortcutMap[k]) {
        e.preventDefault();
        gPressedAt = 0;
        router.push(shortcutMap[k]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  const allItems = useMemo(() => NAV_GROUPS.flatMap((g) => g.items), []);
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((it) => it.label.toLowerCase().includes(q));
  }, [allItems, query]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop 248px paper-2 sidebar */}
      <aside className="hidden md:flex md:w-[248px] md:shrink-0 md:flex-col border-r border-[var(--rule)] bg-[var(--paper-2)]">
        <div className="flex items-center justify-between border-b border-[var(--rule)] px-5 py-4">
          <Link href="/" className="group flex items-baseline gap-2">
            <span className="font-serif text-2xl tracking-tight text-[var(--ink)]">
              Footnote
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--proof-red)]">
              v1
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-2)]">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href !== '/' && pathname.startsWith(`${item.href}/`));
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        prefetch={true}
                        className={`relative flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                          active
                            ? 'bg-[var(--paper)] font-semibold text-[var(--ink)]'
                            : 'text-[var(--ink-2)] hover:bg-[var(--paper)]/60 hover:text-[var(--ink)]'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1 bottom-1 w-[3px] bg-[var(--proof-red)]"
                          />
                        )}
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                          <span>{item.label}</span>
                        </span>
                        {item.href === '/follow-ups' && dueFollowupsCount > 0 && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[var(--proof-red)] text-[var(--paper)]">
                            {dueFollowupsCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--rule)] px-5 py-3 text-xs text-[var(--ink-2)]">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span>MODE</span>
            <span className={dbMode === 'neon' ? 'text-[var(--verified)]' : 'text-[var(--ink)]'}>
              {dbMode === 'neon' ? 'NEON' : 'LOCAL'}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-[11px] font-mono">
            <Link href="/method" className="underline decoration-[var(--rule)] hover:text-[var(--ink)]">
              /method
            </Link>
            <Link href="/privacy" className="underline decoration-[var(--rule)] hover:text-[var(--ink)]">
              /privacy
            </Link>
            <Link href="/remove" className="underline decoration-[var(--rule)] hover:text-[var(--ink)]">
              /remove
            </Link>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {degraded && (
          <div className="border-b border-[var(--caution)]/40 bg-[var(--highlight)]/40 px-4 py-1.5 font-mono text-xs text-[var(--ink)]">
            Notice: Neon Postgres is unreachable; running in local in-memory mode.
          </div>
        )}

        {/* Slim top bar */}
        <header className="flex items-center justify-between gap-3 border-b border-[var(--rule)] bg-[var(--paper)] px-4 sm:px-8 py-2.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="md:hidden font-serif text-xl text-[var(--ink)]">
              Footnote
            </Link>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-2 border border-[var(--rule)] bg-[var(--paper-2)]/60 px-3 py-1.5 text-xs text-[var(--ink-2)] hover:text-[var(--ink)]"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Search or jump…</span>
              <kbd className="hidden sm:inline font-mono text-[10px] border border-[var(--rule)] bg-[var(--paper)] px-1">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/follow-ups"
              aria-label="Follow-ups due"
              className="relative p-1.5 text-[var(--ink-2)] hover:text-[var(--ink)]"
            >
              <Bell className="h-4 w-4" strokeWidth={1.5} />
              {dueFollowupsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[var(--proof-red)]" />
              )}
            </Link>
            <Link
              href="/settings"
              className="border border-[var(--rule)] bg-[var(--paper-2)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink)] hover:border-[var(--ink)]"
              title="Workspace code"
            >
              {workspaceCode}
            </Link>
            {isClerkClientActive() ? (
              <Show when="signed-in">
                <UserButton />
              </Show>
            ) : null}
          </div>
        </header>

        {/* Slim 5-step Mapped progress bar */}
        <div className="hidden sm:flex items-center gap-1 border-b border-[var(--rule)] bg-[var(--paper-2)]/40 px-8 py-1.5 font-mono text-[11px] overflow-x-auto">
          {NAV_GROUPS[0].items.map((st, i) => {
            const active = pathname === st.href || pathname.startsWith(`${st.href}/`);
            return (
              <React.Fragment key={st.href}>
                {i > 0 && <span className="text-[var(--rule)] mx-1">→</span>}
                <Link
                  href={st.href}
                  prefetch={true}
                  className={`px-2 py-0.5 transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--paper)] font-semibold'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {st.label}
                </Link>
              </React.Fragment>
            );
          })}
        </div>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile bottom bar (<768px) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-[var(--rule)] bg-[var(--paper-2)] py-2"
        aria-label="Mobile navigation"
      >
        {[
          { href: '/desk', label: 'Desk', icon: LayoutDashboard },
          { href: '/discover', label: 'Discover', icon: Compass },
          { href: '/drafts', label: 'Drafts', icon: FileText },
          { href: '/outreach', label: 'Outreach', icon: FolderKanban },
          { href: '/settings', label: 'Settings', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-mono ${
                active ? 'text-[var(--proof-red)] font-semibold' : 'text-[var(--ink-2)]'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Command Palette */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[var(--ink)]/30 pt-24 px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-md border border-[var(--ink)] bg-[var(--paper)] p-3"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Command palette"
          >
            <div className="flex items-center gap-2 border-b border-[var(--rule)] pb-2">
              <Search className="h-4 w-4 text-[var(--ink-2)]" strokeWidth={1.5} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to section…"
                className="w-full bg-transparent text-sm outline-none"
              />
              <button type="button" onClick={() => setCmdOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-[var(--ink-2)]" strokeWidth={1.5} />
              </button>
            </div>
            <ul className="mt-2 max-h-64 overflow-y-auto divide-y divide-[var(--rule)]/50">
              {filteredItems.map((it) => {
                const Icon = it.icon;
                return (
                  <li key={it.href}>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        setQuery('');
                        router.push(it.href);
                      }}
                      className="flex w-full items-center justify-between px-2 py-2 text-left text-sm hover:bg-[var(--paper-2)]"
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[var(--ink-2)]" strokeWidth={1.5} />
                        <span>{it.label}</span>
                      </span>
                      <span className="flex items-center gap-2 font-mono text-[10px] text-[var(--ink-2)]">
                        <kbd className="border border-[var(--rule)] bg-[var(--paper-2)] px-1">{it.shortcut}</kbd>
                        <span>{it.href}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {filteredItems.length === 0 && (
                <li className="px-2 py-4 text-center text-xs text-[var(--ink-2)]">
                  No matching section.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
