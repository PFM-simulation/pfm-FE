'use client';

import {
  Activity,
  AlertCircle,
  ChevronDown,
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

const SURFACE_STYLE = {
  backgroundColor: 'var(--pfm-surface, #ffffff)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

const SUBTLE_SURFACE_STYLE = {
  backgroundColor: 'var(--pfm-surface-subtle, #f8fafc)',
  borderColor: 'var(--pfm-border, #e2e8f0)',
};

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
        className="sticky left-0 z-10 w-48 max-w-48 truncate whitespace-nowrap border-r bg-[var(--pfm-surface,#ffffff)] font-mono text-[13px]"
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
          <Badge variant="outline" className="w-16 justify-center bg-[var(--pfm-surface,#ffffff)] font-mono text-xs">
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

interface NodeMetricCardProps {
  icon: typeof Server;
  label: string;
  value: string;
  detail: string;
  className?: string;
}

function NodeMetricCard({ icon: Icon, label, value, detail, className = '' }: NodeMetricCardProps) {
  return (
    <Card className={`shadow-none ${className}`} style={SURFACE_STYLE}>
      <CardHeader className="space-y-2 p-3 pb-2 md:p-5 md:pb-2">
        <CardDescription className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)]">
          {label}
        </CardDescription>
        <CardTitle className="flex items-center gap-2.5 text-2xl text-[var(--pfm-text,#0f172a)] md:gap-3 md:text-3xl">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary-soft,#e0e7ff)] md:h-10 md:w-10">
            <Icon className="h-5 w-5 text-[var(--pfm-primary,#1e3a5f)]" aria-hidden="true" />
          </span>
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-3 pt-0 md:p-5 md:pt-0">
        <p className="text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">{detail}</p>
      </CardContent>
    </Card>
  );
}

interface NodeUsageSummaryProps {
  node: NodeCpuUsageItem;
  locale: string;
  labels: {
    node: string;
    total: string;
    reserved: string;
    usable: string;
    available: string;
    cpuUsage: string;
    load1m: string;
    load5m: string;
    load15m: string;
  };
}

function NodeUsageSummary({ node, locale, labels }: NodeUsageSummaryProps) {
  const usageValue = typeof node.cpuUsagePercent === 'number'
    ? Math.min(100, Math.max(0, node.cpuUsagePercent))
    : 0;
  const usageLabel = typeof node.cpuUsagePercent === 'number'
    ? `${formatNumber(node.cpuUsagePercent, locale)}%`
    : '-';
  const metrics = [
    [labels.total, formatInteger(node.totalCpus, locale)],
    [labels.reserved, formatInteger(node.reservedCpus, locale)],
    [labels.usable, formatInteger(node.usableCpus, locale)],
    [labels.available, formatInteger(node.availableCpuSlots, locale)],
    [labels.load1m, formatNumber(node.loadAverage1m, locale)],
    [labels.load5m, formatNumber(node.loadAverage5m, locale)],
    [labels.load15m, formatNumber(node.loadAverage15m, locale)],
  ];

  return (
    <article
      className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border"
      style={SURFACE_STYLE}
    >
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#64748b)]">
              {labels.node}
            </p>
            <h4 className="truncate font-mono text-sm font-semibold text-[var(--pfm-text,#0f172a)]" title={node.node}>
              {node.node}
            </h4>
          </div>
          <Badge variant="outline" className="shrink-0 bg-[var(--pfm-surface,#ffffff)] font-mono text-xs">
            {usageLabel}
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          <Progress value={usageValue} className="h-2" />
          <span className="sr-only">{labels.cpuUsage}: {usageLabel}</span>
        </div>
      </div>

      <details className="group border-t" style={SUBTLE_SURFACE_STYLE}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-[13px] font-semibold text-[var(--pfm-primary,#1e3a5f)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#1e3a5f)] [&::-webkit-details-marker]:hidden">
          {labels.cpuUsage}
          <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
        </summary>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t px-4 py-3">
          <div className="col-span-2 flex items-baseline justify-between gap-3">
            <dt className="text-xs text-[var(--pfm-text-muted,#64748b)]">{labels.cpuUsage}</dt>
            <dd className="font-mono text-[13px] font-semibold text-[var(--pfm-text,#0f172a)]">{usageLabel}</dd>
          </div>
          {metrics.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-[var(--pfm-text-muted,#64748b)]">{label}</dt>
              <dd className="mt-0.5 truncate font-mono text-[13px] font-semibold text-[var(--pfm-text,#0f172a)]" title={value}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </article>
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
  const nodeMetricLabels = {
    node: t('nodeMonitoring.node'),
    total: t('nodeMonitoring.total'),
    reserved: t('nodeMonitoring.reserved'),
    usable: t('nodeMonitoring.usable'),
    available: t('nodeMonitoring.available'),
    cpuUsage: t('nodeMonitoring.cpuUsage'),
    load1m: t('nodeMonitoring.load1m'),
    load5m: t('nodeMonitoring.load5m'),
    load15m: t('nodeMonitoring.load15m'),
  };

  return (
    <div className="space-y-5 text-[var(--pfm-text,#0f172a)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight md:text-xl">{title ?? t('nodeMonitoring.title')}</h2>
          <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[var(--pfm-text-muted,#64748b)] md:text-sm">
            {description ?? t('nodeMonitoring.description')}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[13px] [@media(pointer:coarse)]:min-h-11"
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <NodeMetricCard
          icon={Server}
          label={t('nodeMonitoring.liveNodes')}
          value={count.isLoading ? '-' : formatInteger(count.data?.totalNodes, locale)}
          detail={`${t('nodeMonitoring.checked')} ${formatCheckedAt(count.data?.checkedAt, locale)}`}
        />
        <NodeMetricCard
          icon={Cpu}
          label={t('nodeMonitoring.cpuUsageNodes')}
          value={cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.totalNodes, locale)}
          detail={`${t('nodeMonitoring.checked')} ${formatCheckedAt(cpuUsageData?.checkedAt, locale)}`}
        />
        <NodeMetricCard
          icon={Activity}
          label={t('nodeMonitoring.reservedCpusPerNode')}
          value={cpuUsage.isLoading ? '-' : formatInteger(cpuUsageData?.reservedCpusPerNode, locale)}
          detail={t('nodeMonitoring.reservedDescription')}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <Card className="overflow-hidden shadow-none" style={SURFACE_STYLE}>
        <CardHeader className="space-y-1 p-4 md:p-5">
          <CardTitle className="text-base md:text-lg">{t('nodeMonitoring.cpuUsageTitle')}</CardTitle>
          <CardDescription className="text-[13px] leading-5">{t('nodeMonitoring.cpuUsageDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="border-t p-3 md:p-0" style={{ borderColor: 'var(--pfm-border, #e2e8f0)' }}>
          <section className="space-y-3 md:hidden" aria-label={t('nodeMonitoring.cpuUsageTitle')}>
            {cpuUsage.isLoading ? (
              <p className="py-8 text-center text-[13px] text-[var(--pfm-text-muted,#64748b)]">
                {t('nodeMonitoring.loading')}
              </p>
            ) : nodeRows.length ? (
              nodeRows.map((node) => (
                <NodeUsageSummary
                  key={node.node}
                  node={node}
                  locale={locale}
                  labels={nodeMetricLabels}
                />
              ))
            ) : (
              <p className="py-8 text-center text-[13px] text-[var(--pfm-text-muted,#64748b)]">
                {t('nodeMonitoring.empty')}
              </p>
            )}
          </section>

          <div className="hidden md:block">
            <Table className="min-w-[840px]" aria-label={t('nodeMonitoring.cpuUsageTitle')}>
            <TableHeader>
              <TableRow className="bg-[var(--pfm-surface-subtle,#f8fafc)] hover:bg-[var(--pfm-surface-subtle,#f8fafc)]">
                <TableHead className="sticky left-0 z-10 w-48 max-w-48 border-r bg-[var(--pfm-surface-subtle,#f8fafc)] text-xs">
                  {t('nodeMonitoring.node')}
                </TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.total')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.reserved')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.usable')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.available')}</TableHead>
                <TableHead className="text-xs">{t('nodeMonitoring.cpuUsage')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.load1m')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.load5m')}</TableHead>
                <TableHead className="text-right text-xs">{t('nodeMonitoring.load15m')}</TableHead>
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
        </CardContent>
      </Card>
    </div>
  );
}
