'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FlaskConical, PlayCircle } from 'lucide-react';
import { SimulationListCard } from './SimulationListCard';
import { JobResultListCard } from './JobResultListCard';
import type { SimulationSummary } from '@/lib/api/simulations';
import type { ResultSummary } from '@/lib/api/results';

export type WorkspaceTabKey = 'simulations' | 'lab';

interface WorkspaceTabsCardProps {
  activeTab: WorkspaceTabKey;
  onTabChange: (tab: WorkspaceTabKey) => void;
  // simulations
  currentSimulationId: string | null;
  onSelectSimulation: (sim: SimulationSummary) => void;
  simulationRefreshKey?: number;
  // jobs / results
  currentSimulationTitle?: string | null;
  jobResultRefreshKey?: number;
  actionsDisabled?: boolean;
  onCancelJob?: (jobId: string) => void;
  // 결과 행 선택과 시각화 열기 액션을 분리한다.
  onSelectResult?: (result: ResultSummary) => void;
  onOpenResultVisualization?: (result: ResultSummary) => void;
  selectedResultId?: string | null;
}

// 사이드바 워크스페이스 카드를 한 탭 뷰로 통합한다.
export function WorkspaceTabsCard({
  activeTab,
  onTabChange,
  currentSimulationId,
  onSelectSimulation,
  simulationRefreshKey,
  currentSimulationTitle,
  jobResultRefreshKey,
  actionsDisabled = false,
  onCancelJob,
  onSelectResult,
  onOpenResultVisualization,
  selectedResultId = null,
}: WorkspaceTabsCardProps) {
  return (
    <Card>
      <Tabs value={activeTab} onValueChange={(v) => onTabChange(v as WorkspaceTabKey)}>
        <div className="px-3 pt-3 md:px-4 md:pt-4">
          <TabsList className="grid h-auto w-full grid-cols-2">
            <TabsTrigger value="simulations" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <FlaskConical className="h-3 w-3 shrink-0" />
              <span className="hidden min-w-0 truncate sm:inline">시뮬레이션</span>
              <span className="min-w-0 truncate sm:hidden">시뮬</span>
            </TabsTrigger>
            <TabsTrigger value="lab" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <PlayCircle className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">Result</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <CardContent className="pt-3">
          <TabsContent value="simulations" className="mt-0">
            <SimulationListCard
              bare
              currentSimulationId={currentSimulationId}
              onSelect={onSelectSimulation}
              refreshKey={simulationRefreshKey}
            />
          </TabsContent>
          <TabsContent value="lab" className="mt-0">
            <JobResultListCard
              bare
              simulationId={currentSimulationId}
              simulationTitle={currentSimulationTitle ?? null}
              refreshKey={jobResultRefreshKey}
              actionsDisabled={actionsDisabled}
              onCancelJob={onCancelJob}
              onSelectResult={onSelectResult}
              onOpenResultVisualization={onOpenResultVisualization}
              selectedResultId={selectedResultId}
            />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
