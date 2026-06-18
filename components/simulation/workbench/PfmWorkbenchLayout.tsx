'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PfmWorkbenchLayoutProps {
  workspaceTitle: string;
  workspaceSubtitle?: string | null;
  toolbarActions: ReactNode;
  sidebar: ReactNode;
  contextPanel: ReactNode;
  children: ReactNode;
}

export function PfmWorkbenchLayout({
  workspaceTitle,
  workspaceSubtitle,
  toolbarActions,
  sidebar,
  contextPanel,
  children,
}: PfmWorkbenchLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isContextOpen, setIsContextOpen] = useState(true);

  return (
    <section className="h-[calc(100svh-4rem)] overflow-hidden bg-[#f7f9fc] px-3 py-4 text-slate-900 sm:px-4 lg:px-5">
      <div className="mx-auto flex h-full w-full max-w-[min(118rem,calc(100vw-1rem))] flex-col gap-3">
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm md:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-slate-600"
              onClick={() => setIsSidebarOpen(open => !open)}
              title={isSidebarOpen ? '좌측 패널 접기' : '좌측 패널 열기'}
            >
              {isSidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-950 md:text-base">
                {workspaceTitle}
              </h1>
              {workspaceSubtitle && (
                <p className="truncate text-[11px] text-slate-500">
                  {workspaceSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5">
            {toolbarActions}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-slate-600"
              onClick={() => setIsContextOpen(open => !open)}
              title={isContextOpen ? '우측 패널 접기' : '우측 패널 열기'}
            >
              {isContextOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div
          className={cn(
            'grid min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm max-xl:overflow-y-auto',
            isSidebarOpen && isContextOpen && 'xl:grid-cols-[300px_minmax(0,1fr)_330px]',
            isSidebarOpen && !isContextOpen && 'xl:grid-cols-[300px_minmax(0,1fr)]',
            !isSidebarOpen && isContextOpen && 'xl:grid-cols-[minmax(0,1fr)_330px]',
            !isSidebarOpen && !isContextOpen && 'xl:grid-cols-1',
            'max-xl:grid-cols-1',
          )}
        >
          {isSidebarOpen && (
            <aside className="h-full min-h-0 overflow-hidden border-r border-slate-200 bg-white max-xl:h-[calc(100svh-9rem)] max-xl:border-b max-xl:border-r-0">
              {sidebar}
            </aside>
          )}

          <main className="h-full min-h-0 min-w-0 overflow-hidden bg-[#f7f9fc] max-xl:h-[calc(100svh-9rem)]">
            {children}
          </main>

          {isContextOpen && (
            <aside className="h-full min-h-0 overflow-hidden border-l border-slate-200 bg-white max-xl:h-[calc(100svh-9rem)] max-xl:border-l-0 max-xl:border-t">
              {contextPanel}
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
