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
import {
  MobileExpandableListItem,
  type MobileExpandableListItemDensity,
} from '@/components/common/MobileExpandableListItem';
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
import type { LabHealthStatus } from '@/hooks/useLabHealthCheck';

interface NodeMonitoringPanelProps {
  count: NodeMonitoringReadState<NodeCountResponse>;
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  isRefreshing: boolean;
  onRefresh: () => void;
  healthStatus?: LabHealthStatus;
  mobileListDensity?: MobileExpandableListItemDensity;
  showRefresh?: boolean;
  title?: string;
  description?: string;
}

interface NodeMonitoringSummaryPanelProps extends NodeMonitoringPanelProps {
  compact?: boolean;
}

interface NodeCpuUsagePanelProps {
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  mobileListDensity?: MobileExpandableListItemDensity;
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
        <ApiErrorDetailsPanel error={error} audience="admin" />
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
      <TableCell className="font-mono text-xs">{node.node}</TableCell>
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

function MobileNodeUsageItem({
  node,
  locale,
  density,
}: {
  node: NodeCpuUsageItem;
  locale: string;
  density: MobileExpandableListItemDensity;
}) {
  const { t } = useOptionalLanguage();
  const usageValue = typeof node.cpuUsagePercent === 'number'
    ? Math.min(100, Math.max(0, node.cpuUsagePercent))
    : 0;

  return (
    <MobileExpandableListItem
      density={density}
      detailsPresentation={density === 'compact' ? 'attached-card' : 'inline'}
      itemValue={node.node}
      triggerLabel={`${node.node} details`}
      summary={(
        <div className="flex min-w-0 items-center justify-between gap-3">
          <strong className="min-w-0 truncate font-mono text-sm">{node.node}</strong>
          <Badge variant={getUsageBadgeVariant(node.cpuUsagePercent)} className="shrink-0 tabular-nums">
            {typeof node.cpuUsagePercent === 'number' ? `${formatNumber(node.cpuUsagePercent, locale)}%` : '-'}
          </Badge>
        </div>
      )}
      details={(
        <div className="space-y-3 text-sm">
          <Progress value={usageValue} className="h-2" />
          <dl className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">{t('nodeMonitoring.available')}</dt>
              <dd>{formatInteger(node.availableCpuSlots, locale)} / {formatInteger(node.usableCpus, locale)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">{t('nodeMonitoring.total')}</dt>
              <dd>{formatInteger(node.totalCpus, locale)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">{t('nodeMonitoring.reserved')}</dt>
              <dd>{formatInteger(node.reservedCpus, locale)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">{t('nodeMonitoring.load1m')}</dt>
              <dd className="tabular-nums">
                {formatNumber(node.loadAverage1m, locale)} · {formatNumber(node.loadAverage5m, locale)} · {formatNumber(node.loadAverage15m, locale)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    />
  );
}

export function NodeMonitoringSummaryPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
  showRefresh = true,
  compact = false,
  healthStatus,
  title,
  description,
}: NodeMonitoringSummaryPanelProps) {
  const { language, t } = useOptionalLanguage();
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const cpuUsageData = cpuUsage.data;

  return (
    <div className="space-y-4">
      <div className={compact
        ? 'flex flex-col gap-3'
        : 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[length:var(--font-size-title,18px)] font-semibold tracking-tight">
              {title ?? t('nodeMonitoring.title')}
            </h2>
            {healthStatus === 'unchecked' ? (
              <Badge
                variant="outline"
                role="status"
                aria-live="polite"
                aria-label="Health Check: 확인 전"
                className="h-5 w-5 justify-center rounded-full border-slate-200 bg-slate-50 p-0 dark:border-slate-700 dark:bg-slate-900"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-slate-400 dark:bg-slate-500"
                />
              </Badge>
            ) : healthStatus ? (
              <Badge
                variant="outline"
                role="status"
                aria-live="polite"
                aria-label={`Health Check: ${healthStatus === 'healthy' ? '정상' : '확인 필요'}`}
                className={healthStatus === 'healthy'
                  ? 'gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'gap-1.5 border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300'}
              >
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-full ${
                    healthStatus === 'healthy' ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                {healthStatus === 'healthy' ? '정상' : '확인 필요'}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description ?? t('nodeMonitoring.description')}</p>
        </div>
        {showRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={compact ? 'w-full justify-center' : undefined}
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={t('nodeMonitoring.refresh')}
            data-mobile-icon-action="true"
          >
            {isRefreshing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            <span data-mobile-action-label>{t('nodeMonitoring.refresh')}</span>
          </Button>
        )}
      </div>

      {count.isError && (
        <NodeMonitoringError error={count.error} title={t('nodeMonitoring.countError')} />
      )}

      <Card className="overflow-hidden md:hidden" data-mobile-node-summary="true">
        <CardContent className="p-0">
          <dl className="grid grid-cols-3 divide-x">
            <div className="min-w-0 px-2 py-3 text-center" data-mobile-node-stat="live-nodes">
              <dt className="flex min-h-7 items-center justify-center gap-1 text-[10px] leading-3 text-muted-foreground">
                <Server aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="break-words">{t('nodeMonitoring.liveNodes')}</span>
              </dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {count.isLoading ? '-' : formatInteger(count.data?.totalNodes, locale)}
              </dd>
            </div>
            <div className="min-w-0 px-2 py-3 text-center" data-mobile-node-stat="usage-nodes">
              <dt className="flex min-h-7 items-center justify-center gap-1 text-[10px] leading-3 text-muted-foreground">
                <Cpu aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="break-words">{t('nodeMonitoring.cpuUsageNodes')}</span>
              </dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.totalNodes, locale)}
              </dd>
            </div>
            <div className="min-w-0 px-2 py-3 text-center" data-mobile-node-stat="reserved-cores">
              <dt className="flex min-h-7 items-center justify-center gap-1 text-[10px] leading-3 text-muted-foreground">
                <Activity aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="break-words">{t('nodeMonitoring.reservedCpusPerNode')}</span>
              </dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.reservedCpusPerNode, locale)}
              </dd>
            </div>
          </dl>
          <p className="border-t px-3 py-2 text-center text-[11px] text-muted-foreground">
            {t('nodeMonitoring.checked')} {formatCheckedAt(cpuUsageData?.checkedAt ?? count.data?.checkedAt, locale)}
          </p>
        </CardContent>
      </Card>

      <div className={compact ? 'hidden gap-2 md:grid' : 'hidden gap-4 md:grid md:grid-cols-3'}>
        <Card>
          <CardHeader className={compact ? 'p-3 pb-2' : 'pb-2'}>
            <CardDescription>{t('nodeMonitoring.liveNodes')}</CardDescription>
            <CardTitle className={`flex items-center gap-2 ${compact ? 'text-2xl' : 'text-3xl'}`}>
              <Server className="h-6 w-6 text-primary" />
              {count.isLoading ? '-' : formatInteger(count.data?.totalNodes, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent className={compact ? 'px-3 pb-3' : undefined}>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.checked')} {formatCheckedAt(count.data?.checkedAt, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className={compact ? 'p-3 pb-2' : 'pb-2'}>
            <CardDescription>{t('nodeMonitoring.cpuUsageNodes')}</CardDescription>
            <CardTitle className={`flex items-center gap-2 ${compact ? 'text-2xl' : 'text-3xl'}`}>
              <Cpu className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.totalNodes, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent className={compact ? 'px-3 pb-3' : undefined}>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.checked')} {formatCheckedAt(cpuUsageData?.checkedAt, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className={compact ? 'p-3 pb-2' : 'pb-2'}>
            <CardDescription>{t('nodeMonitoring.reservedCpusPerNode')}</CardDescription>
            <CardTitle className={`flex items-center gap-2 ${compact ? 'text-2xl' : 'text-3xl'}`}>
              <Activity className="h-6 w-6 text-primary" />
              {cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.reservedCpusPerNode, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent className={compact ? 'px-3 pb-3' : undefined}>
            <p className="text-xs text-muted-foreground">
              {t('nodeMonitoring.reservedDescription')}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function NodeCpuUsagePanel({
  cpuUsage,
  mobileListDensity = 'standard',
}: NodeCpuUsagePanelProps) {
  const { language, t } = useOptionalLanguage();
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const nodeRows = cpuUsage.data?.nodes ?? [];

  return (
    <div className="space-y-4">
      {cpuUsage.isError && (
        <NodeMonitoringError error={cpuUsage.error} title={t('nodeMonitoring.cpuError')} />
      )}

      <Card className="overflow-hidden max-md:rounded-none max-md:border-x-0">
        <CardHeader className="pb-1 max-md:p-3 max-md:pb-2 md:pb-1">
          <CardTitle className="text-base md:text-2xl">{t('nodeMonitoring.cpuUsageTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0 md:px-6 md:pb-6 md:pt-0">
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('nodeMonitoring.node')}</TableHead>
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
          </div>
          <div
            className={mobileListDensity === 'compact' ? 'md:hidden' : 'space-y-2 p-2 md:hidden'}
            data-mobile-node-list="true"
          >
            {cpuUsage.isLoading ? (
              <p className="px-3 py-10 text-center text-sm text-muted-foreground">
                {t('nodeMonitoring.loading')}
              </p>
            ) : nodeRows.length ? (
              nodeRows.map(node => (
                <MobileNodeUsageItem
                  key={node.node}
                  node={node}
                  locale={locale}
                  density={mobileListDensity}
                />
              ))
            ) : (
              <p className="px-3 py-10 text-center text-sm text-muted-foreground">
                {t('nodeMonitoring.empty')}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function NodeMonitoringPanel(props: NodeMonitoringPanelProps) {
  return (
    <div className="space-y-4">
      <NodeMonitoringSummaryPanel {...props} />
      <NodeCpuUsagePanel
        cpuUsage={props.cpuUsage}
        mobileListDensity={props.mobileListDensity}
      />
    </div>
  );
}
