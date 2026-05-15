'use client';

import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { MessageSquare, FlaskConical, PlayCircle } from 'lucide-react';
import { SessionListCard } from './SessionListCard';
import { SimulationListCard } from './SimulationListCard';
import { JobResultListCard } from './JobResultListCard';
import type { ResultSummary, SimulationSummary } from '@/lib/api/simulations';

type TabKey = 'sessions' | 'simulations' | 'lab';

interface WorkspaceTabsCardProps {
  // sessions
  currentSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  sessionRefreshKey?: number;
  // simulations
  currentSimulationId: string | null;
  onSelectSimulation: (sim: SimulationSummary) => void;
  simulationRefreshKey?: number;
  // jobs / results
  currentSimulationTitle?: string | null;
  jobResultRefreshKey?: number;
  actionsDisabled?: boolean;
  onCancelJob?: (jobId: string) => void;
  // 완료된 결과 클릭 시 시각화 열기
  onSelectResult?: (result: ResultSummary) => void;
}

// 사이드바 세 카드(내 세션 / 내 시뮬레이션 / Lab Task·Result)를
// 한 카드의 탭 뷰로 통합한다.
export function WorkspaceTabsCard({
  currentSessionId,
  onSelectSession,
  onNewSession,
  sessionRefreshKey,
  currentSimulationId,
  onSelectSimulation,
  simulationRefreshKey,
  currentSimulationTitle,
  jobResultRefreshKey,
  actionsDisabled = false,
  onCancelJob,
  onSelectResult,
}: WorkspaceTabsCardProps) {
  const [tab, setTab] = useState<TabKey>('sessions');

  return (
    <Card>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <div className="px-3 pt-3 md:px-4 md:pt-4">
          <TabsList className="grid w-full grid-cols-3 h-auto">
            <TabsTrigger value="sessions" className="text-[11px] md:text-xs gap-1 py-1.5">
              <MessageSquare className="h-3 w-3 md:h-3.5 md:w-3.5" />
              <span className="hidden sm:inline">내 세션</span>
              <span className="sm:hidden">세션</span>
            </TabsTrigger>
            <TabsTrigger value="simulations" className="text-[11px] md:text-xs gap-1 py-1.5">
              <FlaskConical className="h-3 w-3 md:h-3.5 md:w-3.5" />
              <span className="hidden sm:inline">시뮬레이션</span>
              <span className="sm:hidden">시뮬</span>
            </TabsTrigger>
            <TabsTrigger value="lab" className="text-[11px] md:text-xs gap-1 py-1.5">
              <PlayCircle className="h-3 w-3 md:h-3.5 md:w-3.5" />
              <span>Task/Result</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <CardContent className="pt-3">
          <TabsContent value="sessions" className="mt-0">
            <SessionListCard
              bare
              currentSessionId={currentSessionId}
              onSelect={onSelectSession}
              onNew={onNewSession}
              refreshKey={sessionRefreshKey}
            />
          </TabsContent>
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
            />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
