'use client';

import { useId } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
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
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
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

function formatCheckedAt(value: string | null | undefined, locale: string): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function formatNumber(value: number | null | undefined, locale: string, digits = 1): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return value.toLocaleString(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function formatInteger(value: number | null | undefined, locale: string): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return value.toLocaleString(locale, { maximumFractionDigits: 0 });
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

function NodeUsageRow({ node, locale }: { node: NodeCpuUsageItem; locale: string }) {
  const usageValue = typeof node.cpuUsagePercent === 'number'
    ? Math.min(100, Math.max(0, node.cpuUsagePercent))
    : 0;

  return (
    <TableRow>
      <TableCell
        className="sticky left-0 z-10 w-28 max-w-28 truncate whitespace-nowrap bg-background font-mono text-xs max-sm:border-r sm:w-48 sm:max-w-48"
        title={node.node}
      >
        {node.node}
      </TableCell>
      <TableCell className="text-right">{formatInteger(node.totalCpus, locale)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.reservedCpus, locale)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.usableCpus, locale)}</TableCell>
      <TableCell className="text-right">{formatInteger(node.availableCpuSlots, locale)}</TableCell>
      <TableCell className="min-w-[180px]">
        <div className="flex items-center gap-2">
          <Progress value={usageValue} className="h-2" />
          <Badge variant={getUsageBadgeVariant(node.cpuUsagePercent)} className="w-16 justify-center">
            {typeof node.cpuUsagePercent === 'number' ? `${formatNumber(node.cpuUsagePercent, locale)}%` : '-'}
          </Badge>
        </div>
      </TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage1m, locale)}</TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage5m, locale)}</TableCell>
      <TableCell className="text-right">{formatNumber(node.loadAverage15m, locale)}</TableCell>
    </TableRow>
  );
}

export function NodeMonitoringPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
  title,
  description,
}: NodeMonitoringPanelProps) {
  const { language, t } = useOptionalLanguage();
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const cpuUsageData = cpuUsage.data;
  const nodeRows = cpuUsageData?.nodes ?? [];
  const hasNodeRows = !cpuUsage.isLoading && nodeRows.length > 0;
  const tableScrollHintId = useId();
  const tableScrollHint = t('nodeMonitoring.horizontalScrollHint');

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title ?? t('nodeMonitoring.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{description ?? t('nodeMonitoring.description')}</p>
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
          {t('nodeMonitoring.refresh')}
        </Button>
      </div>

      {count.isError && (
        <NodeMonitoringError error={count.error} title={t('nodeMonitoring.countError')} />
      )}
      {cpuUsage.isError && (
        <NodeMonitoringError error={cpuUsage.error} title={t('nodeMonitoring.cpuError')} />
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t('nodeMonitoring.liveNodes')}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Server className="h-6 w-6 text-primary" />
              {count.isLoading ? '-' : formatInteger(count.data?.totalNodes, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.checked')} {formatCheckedAt(count.data?.checkedAt, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t('nodeMonitoring.cpuUsageNodes')}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Cpu className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.totalNodes, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.checked')} {formatCheckedAt(cpuUsageData?.checkedAt, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t('nodeMonitoring.reservedCpusPerNode')}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Activity className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.reservedCpusPerNode, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.reservedDescription')}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle>{t('nodeMonitoring.cpuUsageTitle')}</CardTitle>
          <CardDescription>{t('nodeMonitoring.cpuUsageDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-4 sm:px-6 sm:pb-6">
          {hasNodeRows && (
            <p
              id={tableScrollHintId}
              role="note"
              className="flex items-center gap-2 px-4 pb-3 text-xs text-muted-foreground sm:hidden"
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tableScrollHint}</span>
            </p>
          )}
          <Table
            aria-describedby={hasNodeRows ? tableScrollHintId : undefined}
            className="min-w-[760px]"
            tabIndex={hasNodeRows ? 0 : undefined}
          >
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 w-28 max-w-28 bg-background max-sm:border-r sm:w-48 sm:max-w-48">
                  {t('nodeMonitoring.node')}
                </TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.total')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.reserved')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.usable')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.available')}</TableHead>
                <TableHead>{t('nodeMonitoring.cpuUsage')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.load1m')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.load5m')}</TableHead>
                <TableHead className="text-right">{t('nodeMonitoring.load15m')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cpuUsage.isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                    {t('nodeMonitoring.loading')}
                  </TableCell>
                </TableRow>
              ) : nodeRows.length ? (
                nodeRows.map((node) => (
                  <NodeUsageRow key={node.node} node={node} locale={locale} />
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                    {t('nodeMonitoring.empty')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
