'use client';

import React from 'react';
import { SlidersHorizontal, Info } from 'lucide-react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';

import { isLabserverConfigured } from '@/lib/api/labserver';
import { TrameControlPanel } from './TrameControlPanel';
import { TrameExportCenter } from './TrameExportCenter';
import { TrameViewer } from './TrameViewer';
import { CompositeDialog } from './CompositeDialog';

interface AdvancedTramePanelProps {
  /** Lab Server trame session_id. null이면 비활성. */
  sessionId: string | null;
  fieldsAvailable?: string[];
  className?: string;
}

/**
 * Lab Server Gateway 직결 고급 시각화 패널(컨트롤 / Export / Interactive viewer / Composite).
 * 다음 두 조건을 모두 만족할 때만 활성화된다:
 *  - NEXT_PUBLIC_LAB_SERVER_URL 설정됨 (isLabserverConfigured)
 *  - 유효한 trame session_id 존재
 * 그 외에는 기존 orchestration iframe viewer만으로 동작하며 본 패널은 안내만 표시한다.
 */
export function AdvancedTramePanel({ sessionId, fieldsAvailable, className }: AdvancedTramePanelProps) {
  const configured = isLabserverConfigured();

  if (!configured) {
    return (
      <div className={className}>
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription>
            고급 trame 기능(컨트롤·Export·Composite·Interactive viewer)을 사용하려면
            <code className="mx-1 rounded bg-muted px-1 py-0.5 text-xs">NEXT_PUBLIC_LAB_SERVER_URL</code>
            환경변수 설정이 필요합니다.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!sessionId) {
    return (
      <div className={className}>
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription>
            활성화된 시각화 세션이 없어 고급 컨트롤을 사용할 수 없습니다. 시각화를 먼저 생성하세요.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <SlidersHorizontal className="h-4 w-4" />
          고급 시각화 (Lab Server 직결)
        </div>
        <CompositeDialog sessionId={sessionId} fieldsAvailable={fieldsAvailable} />
      </div>

      <Tabs defaultValue="controls">
        <TabsList>
          <TabsTrigger value="controls">컨트롤</TabsTrigger>
          <TabsTrigger value="export">Export</TabsTrigger>
          <TabsTrigger value="viewer">Interactive Viewer</TabsTrigger>
        </TabsList>
        <TabsContent value="controls" className="pt-3">
          <TrameControlPanel sessionId={sessionId} fieldsAvailable={fieldsAvailable} />
        </TabsContent>
        <TabsContent value="export" className="pt-3">
          <TrameExportCenter sessionId={sessionId} />
        </TabsContent>
        <TabsContent value="viewer" className="pt-3">
          <TrameViewer sessionId={sessionId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
