'use client';

import { Activity, AlertCircle, RefreshCw } from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminErrorDescription } from '@/components/pages/admin/adminSharedPresenters';
import { formatDate } from '@/components/pages/admin/adminFormatters';
import type {
  SystemHealthResponse,
  SystemReadyResponse,
} from '@/lib/api/admin';

interface AdminSystemStatusReadState<TData> {
  data?: TData;
  error: unknown;
  isError: boolean;
  isLoading: boolean;
}

interface AdminSystemStatusPanelProps {
  health: AdminSystemStatusReadState<SystemHealthResponse>;
  ready: AdminSystemStatusReadState<SystemReadyResponse>;
  isRefreshing: boolean;
  onRefresh: () => void;
}

/**
 * `up`/`true` 만 정상으로 표시한다. 색상만으로 상태를 구분하지 않도록 문자열 라벨을 함께 둔다.
 */
function ServiceStateBadge({ label, isUp }: { label: string; isUp: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
      <span className="text-sm font-medium">{label}</span>
      <Badge variant={isUp ? 'default' : 'secondary'}>{isUp ? 'up' : 'down'}</Badge>
    </div>
  );
}

export function AdminSystemStatusPanel({
  health,
  ready,
  isRefreshing,
  onRefresh,
}: AdminSystemStatusPanelProps) {
  const healthServices = health.data?.services;
  const readyServices = ready.data?.services;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Status
          </CardTitle>
          <CardDescription>
            API server health and readiness for the AI, Lab, and storage integrations.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {health.isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>System health failed</AlertTitle>
            <AdminErrorDescription error={health.error} />
          </Alert>
        )}
        {ready.isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>System readiness failed</AlertTitle>
            <AdminErrorDescription error={ready.error} />
          </Alert>
        )}

        {health.isLoading || ready.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading system status...</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-label="Service health" className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">Health</h3>
                {health.data && <Badge variant="secondary">{health.data.status}</Badge>}
                {health.data && (
                  <span className="text-xs text-muted-foreground">
                    {formatDate(health.data.timestamp)}
                  </span>
                )}
              </div>
              {healthServices ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <ServiceStateBadge label="API" isUp={healthServices.api === 'up'} />
                  <ServiceStateBadge label="AI" isUp={healthServices.ai === 'up'} />
                  <ServiceStateBadge label="Lab" isUp={healthServices.lab === 'up'} />
                  <ServiceStateBadge label="Storage" isUp={healthServices.storage === 'up'} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No health data.</p>
              )}
            </section>

            <section aria-label="Service readiness" className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">Readiness</h3>
                {ready.data && (
                  <Badge variant={ready.data.ready ? 'default' : 'secondary'}>
                    {ready.data.ready ? 'ready' : 'not ready'}
                  </Badge>
                )}
              </div>
              {readyServices ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <ServiceStateBadge label="AI" isUp={readyServices.ai} />
                  <ServiceStateBadge label="Lab" isUp={readyServices.lab} />
                  <ServiceStateBadge label="Storage" isUp={readyServices.storage} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No readiness data.</p>
              )}
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
