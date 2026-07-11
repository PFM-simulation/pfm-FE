'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FlaskConical, PlayCircle } from 'lucide-react';
import { SimulationListCard } from '@/components/simulation/sessions/SimulationListCard';
import { JobResultListCard } from '@/components/simulation/results/JobResultListCard';
import type { SimulationSummary } from '@/lib/api/simulations';
import type { ResultSummary } from '@/lib/api/results';

export type WorkspaceTabKey = 'simulations' | 'lab';

interface WorkspaceSimulationListProps {
  currentSimulationId: string | null;
  onSelectSimulation: (sim: SimulationSummary) => void;
  simulationRefreshKey?: number;
}

interface WorkspaceJobResultsProps {
  currentSimulationId: string | null;
  currentSimulationTitle?: string | null;
  jobResultRefreshKey?: number;
  actionsDisabled?: boolean;
  onCancelJob?: (jobId: string) => void;
  onSelectResult?: (result: ResultSummary) => void;
  onOpenResultVisualization?: (result: ResultSummary) => void;
  canOpenFeedbackSheet?: boolean;
  onOpenFeedbackSheet?: (jobId: string) => void;
  selectedResultId?: string | null;
}

interface WorkspaceTabsCardProps {
  activeTab: WorkspaceTabKey;
  onTabChange: (tab: WorkspaceTabKey) => void;
  simulations: WorkspaceSimulationListProps;
  jobResults: WorkspaceJobResultsProps;
}

// 사이드바 워크스페이스 카드를 한 탭 뷰로 통합한다.
export function WorkspaceTabsCard({
  activeTab,
  onTabChange,
  simulations,
  jobResults,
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
              currentSimulationId={simulations.currentSimulationId}
              onSelect={simulations.onSelectSimulation}
              refreshKey={simulations.simulationRefreshKey}
            />
          </TabsContent>
          <TabsContent value="lab" className="mt-0">
            <JobResultListCard
              bare
              simulationId={jobResults.currentSimulationId}
              simulationTitle={jobResults.currentSimulationTitle ?? null}
              refreshKey={jobResults.jobResultRefreshKey}
              actionsDisabled={jobResults.actionsDisabled ?? false}
              onCancelJob={jobResults.onCancelJob}
              onSelectResult={jobResults.onSelectResult}
              onOpenResultVisualization={jobResults.onOpenResultVisualization}
              canOpenFeedbackSheet={jobResults.canOpenFeedbackSheet ?? false}
              onOpenFeedbackSheet={jobResults.onOpenFeedbackSheet}
              selectedResultId={jobResults.selectedResultId ?? null}
            />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
