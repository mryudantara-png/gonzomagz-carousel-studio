'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Database,
  FileText,
  Kanban,
  Layers,
  Menu,
  Radar,
  X,
} from 'lucide-react';
import { NAV_ITEMS, type NavItemConfig } from '@/lib/constants';

function NavIcon({ name, isActive }: { name: NavItemConfig['iconName']; isActive: boolean }) {
  const iconClass = isActive ? 'text-[#2563EB]' : 'text-[#6B7280] group-hover:text-[#111827]';
  const props = { className: `h-4 w-4 shrink-0 transition-colors ${iconClass}`, strokeWidth: 1.75 };

  switch (name) {
    case 'radar':
      return <Radar {...props} />;
    case 'file-text':
      return <FileText {...props} />;
    case 'kanban':
      return <Kanban {...props} />;
    case 'layers':
      return <Layers {...props} />;
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[#E5E7EB] px-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111827] text-xs font-semibold tracking-tight text-white">
            G
          </span>
          <div className="leading-tight">
            <span className="block text-[13.5px] font-semibold tracking-tight text-[#111827]">
              Gonzomagz Studio
            </span>
            <span className="block text-[11px] text-[#6B7280]">
              Editorial Workspace
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] lg:hidden"
          aria-label="Tutup navigasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Menu Utama">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            (item.href === '/trend-radar' && pathname === '/') ||
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] transition-colors lg:min-h-0 lg:text-[13.5px] ${
                isActive
                  ? 'bg-[#EFF6FF] font-medium text-[#2563EB]'
                  : 'font-normal text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#2563EB]"
                />
              )}
              <NavIcon name={item.iconName} isActive={isActive} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[#E5E7EB] px-4 py-3">
        <div className="flex items-center gap-2 text-[11.5px] text-[#6B7280]">
          <Database className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
          <span className="truncate">Local Storage · Siap Firebase</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#F7F8FA] text-[#111827]">
      {/* Desktop sidebar (240px) */}
      <aside className="hidden w-[240px] shrink-0 border-r border-[#E5E7EB] bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer backdrop + sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#111827]/25"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[240px] max-w-[80vw] flex-col border-r border-[#E5E7EB] bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-[14px] font-semibold tracking-tight text-[#111827]">
              Gonzomagz Studio
            </span>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
