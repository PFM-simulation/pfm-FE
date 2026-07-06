'use client';

import {
  Activity,
  AlertCircle,
  Cpu,
  Loader2,
  RefreshCw,
  Server,
} from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { formatApiError } from '@/lib/api/errors';
import type {
  NodeCountResponse,
  NodeCpuUsageItem,
  NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';
import type { NodeMonitoringReadState } from '@/hooks/useNodeMonitoringQueries';

interface NodeMonitoringPanelProps {
  count: NodeMonitoringReadState<NodeCountResponse>;
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  isRefreshing: boolean;
  onRefresh: () => void;
  title?: string;
  description?: string;
}

function formatCheckedAt(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return value.toLocaleString('ko-KR', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function formatInteger(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return value.toLocaleString('ko-KR', { maximumFractionDigits: 0 });
}

function getUsageBadgeVariant(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'outline';
  if (value >= 90) return 'destructive';
  if (value >= 70) return 'secondary';
  return 'default';
}

function NodeMonitoringError({
  error,
  title,
}: {
  error: unknown;
  title: string;
}) {
  return (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{title}</AlertTitle>
      <div className="space-y-2 text-sm">
        <p>{formatApiError(error)}</p>
        <ApiErrorDetailsPanel error={error} audience="admin" showRawDetails />
      </div>
    </Alert>
  );
}

function NodeUsageRow({ node }: { node: NodeCpuUsageItem }) {
  const usageValue = typeof node.cpuUsagePercent === 'number'
    ? Math.min(100, Math.max(0, node.cpuUsagePercent))
    : 0;

  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{node.node}</TableCell>
      <TableCell className="text-right">{formatInteger(node.totalCpus)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.reservedCpus)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.usableCpus)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.availableCpuSlots)}</TableCell>
      <TableCell className="min-w-[180px]">
        <div className="flex items-center gap-2">
          <Progress value={usageValue} className="h-2" />
          <Badge variant={getUsageBadgeVariant(node.cpuUsagePercent)} className="w-16 justify-center">
            {typeof node.cpuUsagePercent === 'number' ? `${formatNumber(node.cpuUsagePercent)}%` : '-'}
          </Badge>
        </div>
      </TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage1m)}</TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage5m)}</TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage15m)}</TableCell>
    </TableRow>
  );
}

export function NodeMonitoringPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
  title = 'Node Monitoring',
  description = 'Live worker node count and CPU usage from the Lab Gateway.',
}: NodeMonitoringPanelProps) {
  const cpuUsageData = cpuUsage.data;
  const nodeRows = cpuUsageData?.nodes ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          {isRefreshing ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Refresh
        </Button>
      </div>

      {count.isError && (
        <NodeMonitoringError error={count.error} title="Node count request failed" />
      )}
      {cpuUsage.isError && (
        <NodeMonitoringError error={cpuUsage.error} title="Node CPU usage request failed" />
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Live nodes</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Server className="h-6 w-6 text-primary" />
              {count.isLoading ? '-' : formatInteger(count.data?.totalNodes)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Checked {formatCheckedAt(count.data?.checkedAt)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>CPU usage nodes</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Cpu className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.totalNodes)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Checked {formatCheckedAt(cpuUsageData?.checkedAt)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Reserved CPUs per node</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Activity className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.reservedCpusPerNode)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Reserved slots are excluded from automatic allocation.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Node CPU Usage</CardTitle>
          <CardDescription>Per-node capacity, available CPU slots, and load averages.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Node</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Usable</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead>CPU usage</TableHead>
                  <TableHead className="text-right">Load 1m</TableHead>
                  <TableHead className="text-right">Load 5m</TableHead>
                  <TableHead className="text-right">Load 15m</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cpuUsage.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                      Loading node metrics...
                    </TableCell>
                  </TableRow>
                ) : nodeRows.length ? (
                  nodeRows.map((node) => (
                    <NodeUsageRow key={node.node} node={node} />
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                      No node metrics returned.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
