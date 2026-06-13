'use client';

import { AlertCircle, Database } from 'lucide-react';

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
import { formatDate } from '@/components/pages/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/adminSharedPresenters';
import type { SimulationStatusFilter } from '@/components/pages/adminUrlState';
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
  selectedSimulationId: string;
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
  selectedSimulationId,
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
              Review all PFM simulations by status and owner.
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
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Owner ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last Executed</TableHead>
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
                simulations.data.items.map((simulation) => {
                  const isSelected = selectedSimulationId === simulation.simulationId;
                  return (
                    <TableRow
                      key={simulation.simulationId}
                      className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                      onClick={() => onSelectSimulation(simulation.simulationId)}
                    >
                      <TableCell className="max-w-[260px] truncate font-medium">
                        {simulation.title}
                      </TableCell>
                      <TableCell>{simulation.owner.name}</TableCell>
                      <TableCell>
                        <CopyableText value={simulation.owner.userId} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={simulation.status} />
                      </TableCell>
                      <TableCell>{formatDate(simulation.createdAt)}</TableCell>
                      <TableCell>{formatDate(simulation.lastExecutedAt)}</TableCell>
                    </TableRow>
                  );
                })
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
