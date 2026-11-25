'use client';

import { AlertCircle, Database, Eye } from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDate } from '@/components/pages/admin/adminFormatters';
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import {
  AdminErrorDescription,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type { SimulationStatusFilter } from '@/components/pages/admin/adminUrlState';
import type {
  AdminSimulationSummary,
} from '@/lib/api/admin';

interface AdminSimulationListState {
  data?: { items: AdminSimulationSummary[] };
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  isLoading: boolean;
}

interface AdminSimulationsPanelProps {
  ownerUserId: string;
  requestPage: number;
  requestSize: number;
  simulationStatus: SimulationStatusFilter;
  simulations: AdminSimulationListState;
  onOwnerUserIdChange: (ownerUserId: string) => void;
  onPageChange: (page: number) => void;
  onSelectSimulation: (simulationId: string) => void;
  onSizeChange: (size: number) => void;
  onStatusChange: (status: SimulationStatusFilter) => void;
}

const SIMULATION_STATUS_OPTIONS: Array<{ label: string; value: SimulationStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Ready', value: 'ready' },
  { label: 'Queued', value: 'queued' },
  { label: 'Running', value: 'running' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
];

export function AdminSimulationsPanel({
  ownerUserId,
  requestPage,
  requestSize,
  simulationStatus,
  simulations,
  onOwnerUserIdChange,
  onPageChange,
  onSelectSimulation,
  onSizeChange,
  onStatusChange,
}: AdminSimulationsPanelProps) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-col gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Simulations
            </CardTitle>
            <CardDescription>
              Review all PFM simulations by status and owner. MPI shows saved nodes across all Jobs.
            </CardDescription>
          </div>
          <div className="grid gap-3 md:grid-cols-[180px_minmax(220px,1fr)_120px]">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={simulationStatus}
                onValueChange={(value) => onStatusChange(value as SimulationStatusFilter)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIMULATION_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="owner-user-id">Owner userId</Label>
              <Input
                id="owner-user-id"
                value={ownerUserId}
                onChange={(event) => onOwnerUserIdChange(event.target.value.trim())}
                placeholder="account UUID"
              />
            </div>
            <div className="space-y-2">
              <Label>Size</Label>
              <Select
                value={String(requestSize)}
                onValueChange={(value) => onSizeChange(Number(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {simulations.isError && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Simulation list failed</AlertTitle>
            <AdminErrorDescription error={simulations.error} />
          </Alert>
        )}
        <div className="hidden overflow-x-auto md:block">
          {/*
            리스트 아이템은 한눈에 스캔 가능한 짧은 정보만 노출한다.
            소유자 UUID, Job, Result 등 상세 정보는 선택 시 여는 모달에서 보여준다.
          */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead title="Saved MPI nodes across all Jobs">MPI</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {simulations.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Loading simulations...
                  </TableCell>
                </TableRow>
              ) : simulations.data?.items.length ? (
                simulations.data.items.map((simulation) => (
                  <TableRow key={simulation.simulationId}>
                    <TableCell className="max-w-[260px] truncate font-medium">
                      {simulation.title}
                    </TableCell>
                    <TableCell className="max-w-[160px] truncate">
                      {simulation.owner.name}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={simulation.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(simulation.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-[240px] break-words font-mono text-xs">
                      {(simulation.mpiNodes ?? simulation.runningNodes)?.join(', ') || '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-haspopup="dialog"
                        aria-label={`View details for ${simulation.title}`}
                        onClick={() => onSelectSimulation(simulation.simulationId)}
                      >
                        View details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {simulationStatus !== 'all' || ownerUserId
                      ? 'No simulations match current filters.'
                      : 'No simulations.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="md:hidden">
          {simulations.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading simulations...</p>
          ) : simulations.data?.items.length ? (
            simulations.data.items.map((simulation) => (
              <AdminMobileListItem
                key={simulation.simulationId}
                itemValue={simulation.simulationId}
                triggerLabel={`Show details for ${simulation.title}`}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-medium">{simulation.title}</p>
                    <StatusBadge status={simulation.status} />
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Simulation ID</dt>
                      <dd className="mt-1 break-all font-mono text-xs">{simulation.simulationId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Owner</dt>
                      <dd className="mt-1 break-words">{simulation.owner.name || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Created</dt>
                      <dd className="mt-1">{formatDate(simulation.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">MPI</dt>
                      <dd className="mt-1 break-words font-mono text-xs">
                        {(simulation.mpiNodes ?? simulation.runningNodes)?.join(', ') || '-'}
                      </dd>
                    </div>
                  </dl>
                )}
              >
                <div className="flex justify-end border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    aria-haspopup="dialog"
                    aria-label={`View details for ${simulation.title}`}
                    title="View details"
                    onClick={() => onSelectSimulation(simulation.simulationId)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </div>
              </AdminMobileListItem>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {simulationStatus !== 'all' || ownerUserId
                ? 'No simulations match current filters.'
                : 'No simulations.'}
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Page {requestPage}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={requestPage <= 1 || simulations.isFetching}
              onClick={() => onPageChange(requestPage - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                simulations.isFetching
                || !simulations.data
                || simulations.data.items.length !== requestSize
              }
              onClick={() => onPageChange(requestPage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
