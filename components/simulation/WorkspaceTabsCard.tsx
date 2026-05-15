'use client';

import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Cpu, MessageSquare, FlaskConical, PlayCircle } from 'lucide-react';
import { SessionListCard } from './SessionListCard';
import { SimulationListCard } from './SimulationListCard';
import { JobResultListCard } from './JobResultListCard';
import type { ResultSummary, SimulationSummary } from '@/lib/api/simulations';

type TabKey = 'examples' | 'sessions' | 'simulations' | 'lab';

interface WorkspaceTabsCardProps {
  // examples
  examplePrompts?: string[];
  examplesDisabled?: boolean;
  onSelectExample?: (prompt: string) => void;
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
  examplePrompts = [],
  examplesDisabled = false,
  onSelectExample,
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
  const [tab, setTab] = useState<TabKey>('examples');

  return (
    <Card>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <div className="px-3 pt-3 md:px-4 md:pt-4">
          <TabsList className="grid w-full grid-cols-4 h-auto">
            <TabsTrigger value="examples" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <Cpu className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">예시</span>
            </TabsTrigger>
            <TabsTrigger value="sessions" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <MessageSquare className="h-3 w-3 shrink-0" />
              <span className="hidden min-w-0 truncate sm:inline">내 세션</span>
              <span className="min-w-0 truncate sm:hidden">세션</span>
            </TabsTrigger>
            <TabsTrigger value="simulations" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <FlaskConical className="h-3 w-3 shrink-0" />
              <span className="hidden min-w-0 truncate sm:inline">시뮬레이션</span>
              <span className="min-w-0 truncate sm:hidden">시뮬</span>
            </TabsTrigger>
            <TabsTrigger value="lab" className="min-w-0 gap-0.5 px-1 py-1.5 text-[9px] xl:text-[10px]">
              <PlayCircle className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">Task/Result</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <CardContent className="pt-3">
          <TabsContent value="examples" className="mt-0">
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                클릭하면 파라미터를 생성하고 검토 단계로 이동합니다
              </p>
              {examplePrompts.map((prompt, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  className="w-full text-left h-auto py-2 px-3 text-xs whitespace-normal justify-start"
                  onClick={() => onSelectExample?.(prompt)}
                  disabled={examplesDisabled || !onSelectExample}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </TabsContent>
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
