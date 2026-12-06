import React from 'react';

function Bar({ className = '' }) {
  return <div className={`animate-pulse bg-[var(--paper-2)] border border-[var(--rule)]/40 ${className}`} />;
}

export function ShellSkeleton({ children }) {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--paper)]">
      <aside className="hidden md:flex md:w-[248px] md:shrink-0 md:flex-col border-r border-[var(--rule)] bg-[var(--paper-2)] p-4 space-y-5">
        <Bar className="h-7 w-28" />
        <div className="space-y-2 pt-2">
          <Bar className="h-3 w-24" />
          <Bar className="h-8 w-full" />
          <Bar className="h-8 w-full" />
          <Bar className="h-8 w-full" />
          <Bar className="h-8 w-full" />
          <Bar className="h-8 w-full" />
        </div>
        <div className="space-y-2 pt-4">
          <Bar className="h-3 w-24" />
          <Bar className="h-7 w-full" />
          <Bar className="h-7 w-full" />
          <Bar className="h-7 w-full" />
        </div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <div className="border-b border-[var(--rule)] px-8 py-3 flex items-center justify-between">
          <Bar className="h-7 w-44" />
          <div className="flex gap-2">
            <Bar className="h-7 w-7" />
            <Bar className="h-7 w-24" />
          </div>
        </div>
        <div className="border-b border-[var(--rule)] bg-[var(--paper-2)]/40 px-8 py-2 flex gap-3">
          <Bar className="h-4 w-24" />
          <Bar className="h-4 w-24" />
          <Bar className="h-4 w-24" />
          <Bar className="h-4 w-24" />
          <Bar className="h-4 w-24" />
        </div>
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1280px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function HeaderSkeleton() {
  return (
    <div className="space-y-2 border-b border-[var(--rule)] pb-4">
      <Bar className="h-3 w-36" />
      <Bar className="h-9 w-72" />
      <Bar className="h-4 w-96 max-w-full" />
    </div>
  );
}

export function LedgerSkeleton() {
  return (
    <ShellSkeleton>
      <HeaderSkeleton />
      <Bar className="h-24 w-full" />
      <div className="border border-[var(--rule)] divide-y divide-[var(--rule)]">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Bar className="h-8 w-8" />
              <div className="space-y-1.5">
                <Bar className="h-4 w-40" />
                <Bar className="h-3 w-56" />
              </div>
            </div>
            <Bar className="h-6 w-24" />
            <Bar className="h-6 w-20" />
          </div>
        ))}
      </div>
    </ShellSkeleton>
  );
}

export function DossierSkeleton() {
  return (
    <ShellSkeleton>
      <HeaderSkeleton />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <Bar className="h-44 w-full" />
          <Bar className="h-64 w-full" />
          <Bar className="h-40 w-full" />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <Bar className="h-72 w-full" />
          <Bar className="h-36 w-full" />
        </div>
      </div>
    </ShellSkeleton>
  );
}

export function DraftsStudioSkeleton() {
  return (
    <ShellSkeleton>
      <HeaderSkeleton />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 border border-[var(--rule)] min-h-[520px] p-4">
        <div className="lg:col-span-3 space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Bar key={i} className="h-14 w-full" />
          ))}
        </div>
        <div className="lg:col-span-5 space-y-4">
          <Bar className="h-10 w-full" />
          <Bar className="h-10 w-full" />
          <Bar className="h-56 w-full" />
          <Bar className="h-16 w-full" />
        </div>
        <div className="lg:col-span-4 space-y-3">
          <Bar className="h-24 w-full" />
          <Bar className="h-24 w-full" />
          <Bar className="h-24 w-full" />
        </div>
      </div>
    </ShellSkeleton>
  );
}

export function OutreachBoardSkeleton() {
  return (
    <ShellSkeleton>
      <HeaderSkeleton />
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="border border-[var(--rule)] p-3 space-y-2.5 min-h-[280px]">
            <Bar className="h-5 w-full" />
            <Bar className="h-20 w-full" />
            <Bar className="h-20 w-full" />
          </div>
        ))}
      </div>
    </ShellSkeleton>
  );
}

export function CardsGridSkeleton() {
  return (
    <ShellSkeleton>
      <HeaderSkeleton />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Bar className="h-60 w-full" />
        <Bar className="h-60 w-full" />
        <Bar className="h-48 w-full" />
        <Bar className="h-48 w-full" />
      </div>
    </ShellSkeleton>
  );
}
