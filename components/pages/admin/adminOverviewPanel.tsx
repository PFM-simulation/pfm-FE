'use client';

import { AlertCircle } from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/components/pages/admin/adminFormatters';
import {
  AdminErrorDescription,
  ServiceCard,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type { SystemHealth, SystemReady } from '@/lib/api/admin';

interface AdminReadState<TData> {
  data?: TData;
  error: unknown;
  isError: boolean;
  isLoading: boolean;
}

interface AdminOverviewPanelProps {
  health: AdminReadState<SystemHealth>;
  ready: AdminReadState<SystemReady>;
}

export function AdminOverviewPanel({
  health,
  ready,
}: AdminOverviewPanelProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Health</CardTitle>
          <CardDescription>API, AI, Lab, and storage service status.</CardDescription>
        </CardHeader>
        <CardContent>
          {health.isError && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Health check failed</AlertTitle>
              <AdminErrorDescription error={health.error} />
            </Alert>
          )}
          <div className="mb-4 flex items-center justify-between">
            <StatusBadge status={health.data?.status || (health.isLoading ? 'loading' : 'unknown')} />
            <span className="text-xs text-muted-foreground">
              {formatDate(health.data?.timestamp)}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ServiceCard label="API" value={health.data?.services.api} />
            <ServiceCard label="AI" value={health.data?.services.ai} />
            <ServiceCard label="Lab" value={health.data?.services.lab} />
            <ServiceCard label="Storage" value={health.data?.services.storage} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Readiness</CardTitle>
          <CardDescription>Whether PFM dependencies are ready for workloads.</CardDescription>
        </CardHeader>
        <CardContent>
          {ready.isError && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Readiness check failed</AlertTitle>
              <AdminErrorDescription error={ready.error} />
            </Alert>
          )}
          <div className="mb-4">
            <Badge variant={ready.data?.ready ? 'default' : 'secondary'}>
              {ready.data?.ready ? 'ready' : ready.isLoading ? 'loading' : 'not ready'}
            </Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <ServiceCard label="AI" value={ready.data?.services.ai} />
            <ServiceCard label="Lab" value={ready.data?.services.lab} />
            <ServiceCard label="Storage" value={ready.data?.services.storage} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
