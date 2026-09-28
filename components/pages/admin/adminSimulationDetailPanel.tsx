'use client';

import { Children, type ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate } from '@/components/pages/admin/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type { SimulationDetail } from '@/lib/api/admin';
import { AdminParameterProfile } from './AdminParameterProfile';

export const ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME =
  'flex h-[calc(100dvh-1rem)] min-h-0 w-[calc(100vw-1rem)] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 sm:h-[92dvh] sm:max-w-[1440px]';

interface AdminSimulationDetailPanelProps {
  children?: ReactNode;
  isSimulationError: boolean;
  isSimulationLoading: boolean;
  selectedSimulationId: string;
  simulation?: SimulationDetail;
  simulationError: unknown;
  // 소유자 정보와 마지막 실행 시각은 simulation 상세 응답이 아니라 목록 summary에서 전달받는다.
  ownerName?: string | null;
  ownerUserId?: string | null;
  lastExecutedAt?: string | null;
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="break-words text-sm">{value || '-'}</div>
    </div>
  );
}

export function AdminSimulationDetailPanel({
  children,
  isSimulationError,
  isSimulationLoading,
  selectedSimulationId,
  simulation,
  simulationError,
  ownerName,
  ownerUserId,
  lastExecutedAt,
}: AdminSimulationDetailPanelProps) {
  const [jobsContent, resultsContent] = Children.toArray(children);

  return (
    <Card className="min-w-0 rounded-none border-0 shadow-none">
      <CardHeader className="pr-12">
        <CardTitle>Simulation Detail</CardTitle>
        <CardDescription>
          Read-only operational detail for the selected simulation.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-3 sm:px-6">
        {!selectedSimulationId ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>No simulation selected</AlertTitle>
            <AlertDescription>
              Select a simulation from the list to inspect its details.
            </AlertDescription>
          </Alert>
        ) : isSimulationLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading simulation detail...
          </div>
        ) : isSimulationError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Simulation detail failed</AlertTitle>
            <AdminErrorDescription error={simulationError} />
          </Alert>
        ) : simulation ? (
          <Tabs defaultValue="overview" className="min-w-0">
            <div className="overflow-x-auto pb-1">
              <TabsList className="grid h-auto min-w-[30rem] grid-cols-3 sm:min-w-0">
                <TabsTrigger value="overview" className="min-h-10">Overview</TabsTrigger>
                <TabsTrigger value="jobs" className="min-h-10">Jobs</TabsTrigger>
                <TabsTrigger value="results" className="min-h-10">Results &amp; Visualization</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="overview" className="space-y-5 pt-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold leading-tight md:text-lg">
                  {simulation.title}
                </h2>
                <div className="mt-1">
                  <CopyableText
                    value={simulation.simulationId}
                    className="text-muted-foreground"
                    buttonLabel="Copy simulation ID"
                  />
                </div>
              </div>
              <StatusBadge status={simulation.status} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <DetailItem label="Owner" value={ownerName || '-'} />
              <DetailItem
                label="Owner ID"
                value={ownerUserId
                  ? <CopyableText value={ownerUserId} buttonLabel="Copy owner ID" />
                  : '-'}
              />
              <DetailItem
                label="Chat Session"
                value={<CopyableText value={simulation.chatSessionId} buttonLabel="Copy chat session ID" />}
              />
              <DetailItem label="Executable" value={simulation.isExecutable ? 'true' : 'false'} />
              <DetailItem label="Simulation Type" value={simulation.simulationType || '-'} />
              <DetailItem label="Alloy System" value={simulation.alloySystem || '-'} />
              <DetailItem label="Created" value={formatDate(simulation.createdAt)} />
              <DetailItem label="Updated" value={formatDate(simulation.updatedAt)} />
              <DetailItem label="Last Executed" value={formatDate(lastExecutedAt ?? null)} />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">Missing Fields</p>
              {simulation.missingFields.length ? (
                <div className="flex flex-wrap gap-2">
                  {simulation.missingFields.map((field) => (
                    <Badge key={field} variant="outline">{field}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">None</p>
              )}
            </div>

            <div className="space-y-3">
              <details className="rounded-md border bg-background p-3">
                <summary className="min-h-10 cursor-pointer font-medium">Composition</summary>
                <div className="mt-3"><AdminParameterProfile value={simulation.composition} /></div>
              </details>
              <details className="rounded-md border bg-background p-3">
                <summary className="min-h-10 cursor-pointer font-medium">Parameter profile</summary>
                <p className="mt-3 text-sm text-muted-foreground">Current saved settings. Select a Job in the Jobs tab to view its AA_PFM_input.TXT execution input.</p>
                <div className="mt-3"><AdminParameterProfile value={simulation.parameters} /></div>
              </details>
            </div>

            </TabsContent>

            <TabsContent value="jobs" className="pt-2">
              {jobsContent}
            </TabsContent>

            <TabsContent value="results" className="pt-2">
              {resultsContent}
            </TabsContent>
          </Tabs>
        ) : null}
      </CardContent>
    </Card>
  );
}
