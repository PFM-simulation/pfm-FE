'use client';

import type { ReactNode } from 'react';
import { AlertCircle, FileText, Loader2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/components/pages/admin/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type {
  InputPreview,
  SimulationDetail,
} from '@/lib/api/admin';
import { LAB_SIMULATION_PREVIEW_FILENAME } from '@/lib/api/simulations';

interface AdminSimulationDetailPanelProps {
  children?: ReactNode;
  inputPreview: InputPreview | null;
  inputPreviewError: unknown;
  isInputPreviewError: boolean;
  isInputPreviewPending: boolean;
  isSimulationError: boolean;
  isSimulationLoading: boolean;
  selectedSimulationId: string;
  simulation?: SimulationDetail;
  simulationError: unknown;
  // 소유자 정보와 마지막 실행 시각은 simulation 상세 응답이 아니라 목록 summary에서 전달받는다.
  ownerName?: string | null;
  ownerUserId?: string | null;
  lastExecutedAt?: string | null;
  onLoadInputPreview: (simulationId: string) => void;
}

function JsonBlock({
  value,
  emptyLabel = 'null',
}: {
  value: unknown;
  emptyLabel?: string;
}) {
  const text = value === null || value === undefined
    ? emptyLabel
    : JSON.stringify(value, null, 2);

  return (
    <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
      {text}
    </pre>
  );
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
  inputPreview,
  inputPreviewError,
  isInputPreviewError,
  isInputPreviewPending,
  isSimulationError,
  isSimulationLoading,
  selectedSimulationId,
  simulation,
  simulationError,
  ownerName,
  ownerUserId,
  lastExecutedAt,
  onLoadInputPreview,
}: AdminSimulationDetailPanelProps) {
  return (
    <Card className="min-w-0 rounded-none border-0 shadow-none">
      <CardHeader className="pr-12">
        <CardTitle>Simulation Detail</CardTitle>
        <CardDescription>
          Read-only operational detail for the selected simulation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
          <>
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

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">Composition</p>
              <JsonBlock value={simulation.composition} />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">Parameters</p>
              <JsonBlock value={simulation.parameters} emptyLabel="{}" />
            </div>

            <div className="rounded-md border p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Lab submission request preview</p>
                  <p className="text-sm text-muted-foreground">
                    Available after the simulation becomes executable.
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    This is a read-only JSON request snapshot, not the actual runtime input.
                    The Lab Server owns AA_PFM_input.TXT, TDB selection, and runtime package materialization.
                  </p>
                </div>
                <Button
                  variant="outline"
                  disabled={!simulation.isExecutable || isInputPreviewPending}
                  onClick={() => onLoadInputPreview(simulation.simulationId)}
                >
                  {isInputPreviewPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="mr-2 h-4 w-4" />
                  )}
                  Load Preview
                </Button>
              </div>
              {!simulation.isExecutable && (
                <p className="mt-3 text-sm text-muted-foreground">
                  The simulation is not executable yet.
                </p>
              )}
              {isInputPreviewError && (
                <Alert variant="destructive" className="mt-3">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Lab submission request preview failed</AlertTitle>
                  <AdminErrorDescription error={inputPreviewError} />
                </Alert>
              )}
              {inputPreview && inputPreview.simulationId === simulation.simulationId && (
                <div className="mt-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <DetailItem label="Filename" value={LAB_SIMULATION_PREVIEW_FILENAME} />
                    <DetailItem label="Generated" value={formatDate(inputPreview.generatedAt)} />
                  </div>
                  <DetailItem label="Summary" value={inputPreview.summary} />
                  <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
                    {inputPreview.content}
                  </pre>
                </div>
              )}
            </div>

            {children}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
