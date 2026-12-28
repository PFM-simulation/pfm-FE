'use client';

import { RunQualitySessionDialog } from '@/components/simulation/archive/RunQualitySessionDialog';
import { ExperimentQualityReports } from './ExperimentQualityReports';
import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { FeedbackForm, FeedbackFormColumn, FeedbackFormRow } from '@/lib/api/feedbackForms';
import { boardPostTitle } from './feedbackBoardModel';
import { groupExperimentColumns, safeExternalUrl } from './experimentBoardTabs';

/**
 * 실험 게시글의 저장 자료를 7개 탭으로 보여 준다. PC는 한 줄 7칸, 모바일은 같은 탭 줄을 가로로 넘긴다.
 * 파일 표시(미리보기·다운로드)는 기존 첨부 컴포넌트를 `renderFiles`로 받아 그대로 쓴다.
 */
export function ExperimentPostTabs({ form, row, renderFiles }: {
  form: FeedbackForm;
  row: FeedbackFormRow;
  renderFiles: (column: FeedbackFormColumn, value: string | undefined) => ReactNode;
}) {
  const { tabs } = groupExperimentColumns(form);
  const websiteColumn = form.columns.find(column => column.name === '웹사이트 주소');
  let sessionId: string | null = null;
  try {
    const url = new URL(websiteColumn ? row.values[websiteColumn.columnId] : '');
    if (typeof window !== 'undefined' && url.origin === window.location.origin && url.pathname === '/simulation2') sessionId = url.searchParams.get('session');
  } catch { /* 오래된 게시글에 연결 URL이 없으면 세션을 직접 선택한다. */ }
  return <Tabs defaultValue={tabs[0].id} className="min-w-0" data-experiment-post-tabs>
    <div className="-mx-1 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:thin]">
      <TabsList aria-label="실험 저장 자료" className="flex h-auto w-max min-w-full justify-start gap-0 rounded-none rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 p-0 md:grid md:w-full md:grid-cols-7">
        {tabs.map(tab => <TabsTrigger key={tab.id} value={tab.id}
          className="min-h-11 shrink-0 rounded-none border-b-2 border-transparent px-4 text-sm text-slate-600 data-[state=active]:border-emerald-700 data-[state=active]:bg-emerald-50 data-[state=active]:font-semibold data-[state=active]:text-emerald-800 data-[state=active]:shadow-none md:px-2">
          {tab.label}
        </TabsTrigger>)}
      </TabsList>
    </div>
    {tabs.map(tab => <TabsContent key={tab.id} value={tab.id} className="mt-0 min-w-0 space-y-4 rounded-b-lg border border-slate-200 p-3 md:p-4">
      {tab.id === 'quality' && <><ExperimentQualityReports formId={form.formId} rowId={row.rowId} sessionTitle={boardPostTitle(form, row)} />
        <RunQualitySessionDialog sessionId={sessionId} simulationId={null} /></>}
      {tab.items.map(item => <section key={item.label} aria-label={item.label} className="min-w-0 space-y-1">
        <h5 className="text-sm font-semibold text-slate-900">{item.label}</h5>
        {item.column?.description && <p className="text-xs text-slate-500">{item.column.description}</p>}
        <div className="min-w-0 text-sm leading-6">
          {!item.column ? <p className="text-slate-500">이 게시판에는 아직 이 항목이 없습니다.</p>
            : item.column.dataType === 'file' ? renderFiles(item.column, row.values[item.column.columnId])
            : <TextValue name={item.column.name} value={row.values[item.column.columnId]} />}
        </div>
      </section>)}
    </TabsContent>)}
  </Tabs>;
}

function TextValue({ name, value }: { name: string; value: string | undefined }) {
  if (!value?.trim()) return <p className="text-slate-500">등록된 내용이 없습니다.</p>;
  const url = name === '웹사이트 주소' ? safeExternalUrl(value) : null;
  if (url) return <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-blue-700 underline [overflow-wrap:anywhere]">{value.trim()}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></a>;
  return <div className="whitespace-pre-wrap font-mono text-[0.8125rem] [overflow-wrap:anywhere]">{value}</div>;
}
