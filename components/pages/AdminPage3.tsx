'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileText,
  Loader2,
  RefreshCw,
  Shield,
  UserCog,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/apiClient';
import {
  AccountRequestStatus,
  AdminAccountRequest,
  AdminSimulationSummary,
  AdminUser,
  InputPreview,
  SimulationStatus,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  getCurrentAccount,
  getSimulation,
  getSimulationInputPreview,
  getSystemHealth,
  getSystemReady,
  listAdminAccountRequests,
  listAdminSimulations,
  listAdminUsers,
  reviewAccountRequest,
  updateAdminUser,
} from '@/lib/api/admin';

type AdminTab = 'overview' | 'account-requests' | 'users' | 'simulations';
type RequestStatusFilter = AccountRequestStatus | 'all';
type SimulationStatusFilter = SimulationStatus | 'all';

interface ReviewDialogState {
  request: AdminAccountRequest;
  action: 'approve' | 'reject';
}

interface UserUpdateDialogState {
  user: AdminUser;
  role: UserRole;
  status: UserStatus;
}

const ACCOUNT_STATUS_OPTIONS: Array<{ label: string; value: RequestStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
];

const SIMULATION_STATUS_OPTIONS: Array<{ label: string; value: SimulationStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Ready', value: 'ready' },
  { label: 'Queued', value: 'queued' },
  { label: 'Running', value: 'running' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
];

const VALID_TABS = new Set<AdminTab>(['overview', 'account-requests', 'users', 'simulations']);
const VALID_ACCOUNT_STATUSES = new Set<RequestStatusFilter>(['all', 'pending', 'approved', 'rejected']);
const VALID_SIMULATION_STATUSES = new Set<SimulationStatusFilter>([
  'all',
  'draft',
  'ready',
  'queued',
  'running',
  'completed',
  'failed',
]);

function normalizeTab(value: string | null): AdminTab {
  return value && VALID_TABS.has(value as AdminTab) ? (value as AdminTab) : 'overview';
}

function normalizeRequestStatus(value: string | null): RequestStatusFilter {
  return value && VALID_ACCOUNT_STATUSES.has(value as RequestStatusFilter)
    ? (value as RequestStatusFilter)
    : 'pending';
}

function normalizeSimulationStatus(value: string | null): SimulationStatusFilter {
  return value && VALID_SIMULATION_STATUSES.has(value as SimulationStatusFilter)
    ? (value as SimulationStatusFilter)
    : 'all';
}

function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError || (
    !!error
    && typeof error === 'object'
    && 'code' in error
    && 'status' in error
  );
}

function formatError(error: unknown) {
  if (isApiError(error)) {
    return `${error.code}: ${error.message}`;
  }
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}

function getErrorDetails(error: unknown) {
  if (!isApiError(error) || !error.details || Object.keys(error.details).length === 0) {
    return null;
  }
  return error.details;
}

function AdminErrorDescription({ error }: { error: unknown }) {
  const details = getErrorDetails(error);

  return (
    <AlertDescription className="space-y-2">
      <p>{formatError(error)}</p>
      {details ? (
        <pre className="max-h-48 overflow-auto rounded-md bg-background/80 p-2 text-xs">
          {JSON.stringify(details, null, 2)}
        </pre>
      ) : null}
    </AlertDescription>
  );
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function statusBadgeVariant(status: string) {
  if (
    status === 'active'
    || status === 'approved'
    || status === 'up'
    || status === 'ready'
    || status === 'completed'
  ) return 'default';
  if (
    status === 'pending'
    || status === 'degraded'
    || status === 'draft'
    || status === 'queued'
    || status === 'running'
  ) return 'secondary';
  return 'outline';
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
  value: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="break-words text-sm">{value || '-'}</div>
    </div>
  );
}

function PageMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl items-center px-4 py-12">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="mt-2 space-y-4">
          <p>{description}</p>
          {action}
        </AlertDescription>
      </Alert>
    </div>
  );
}

function ServiceCard({
  label,
  value,
}: {
  label: string;
  value: string | boolean | undefined;
}) {
  const text = value === undefined ? 'unknown' : String(value);
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        {text === 'up' || text === 'true' ? (
          <CheckCircle2 className="h-4 w-4 text-green-600" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-600" />
        )}
        <span className="font-medium">{text}</span>
      </div>
    </div>
  );
}

export function AdminPage3() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const rawStatus = searchParams.get('status');
  const activeTab = normalizeTab(searchParams.get('tab'));
  const requestStatus = normalizeRequestStatus(rawStatus);
  const simulationStatus = normalizeSimulationStatus(rawStatus);
  const ownerUserId = searchParams.get('ownerUserId') || '';
  const selectedSimulationId = searchParams.get('simulationId') || '';
  const requestPage = Math.max(1, Number(searchParams.get('page') || 1));
  const requestSize = Math.min(100, Math.max(1, Number(searchParams.get('size') || 20)));

  const [reviewDialog, setReviewDialog] = useState<ReviewDialogState | null>(null);
  const [reviewRole, setReviewRole] = useState<UserRole>('user');
  const [rejectReason, setRejectReason] = useState('');
  const [userDialog, setUserDialog] = useState<UserUpdateDialogState | null>(null);
  const [inputPreview, setInputPreview] = useState<InputPreview | null>(null);

  const accountQueryParams = useMemo(
    () => ({
      status: requestStatus === 'all' ? undefined : requestStatus,
      page: requestPage,
      size: requestSize,
    }),
    [requestStatus, requestPage, requestSize],
  );

  const simulationQueryParams = useMemo(
    () => ({
      status: simulationStatus === 'all' ? undefined : simulationStatus,
      userId: ownerUserId || undefined,
      page: requestPage,
      size: requestSize,
    }),
    [simulationStatus, ownerUserId, requestPage, requestSize],
  );

  const replaceQuery = useCallback((updates: Record<string, string | number | null | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const meQuery = useQuery({
    queryKey: buildAdminQueryKeys.authMe(),
    queryFn: getCurrentAccount,
  });

  const canUseAdmin =
    meQuery.data?.role === 'admin' && meQuery.data?.status === 'active';

  const healthQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemHealth(),
    queryFn: getSystemHealth,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

  const readyQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemReady(),
    queryFn: getSystemReady,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

  const accountRequestsQuery = useQuery({
    queryKey: buildAdminQueryKeys.accountRequests(accountQueryParams),
    queryFn: () => listAdminAccountRequests(accountQueryParams),
    enabled: canUseAdmin,
  });

  const usersQuery = useQuery({
    queryKey: buildAdminQueryKeys.users(),
    queryFn: listAdminUsers,
    enabled: canUseAdmin,
  });

  const simulationsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulations(simulationQueryParams),
    queryFn: () => listAdminSimulations(simulationQueryParams),
    enabled: canUseAdmin && activeTab === 'simulations',
  });

  const selectedSimulationQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationDetail(selectedSimulationId),
    queryFn: () => getSimulation(selectedSimulationId),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  const inputPreviewMutation = useMutation({
    mutationFn: getSimulationInputPreview,
    onSuccess: (data) => {
      setInputPreview(data);
    },
    onError: (error) => {
      const isNotExecutable = isApiError(error) && error.status === 409;
      toast({
        title: isNotExecutable ? 'Input preview unavailable' : 'Input preview failed',
        description: isNotExecutable
          ? 'The simulation is not executable yet.'
          : formatError(error),
        variant: 'destructive',
      });
    },
  });
  const resetInputPreviewMutation = inputPreviewMutation.reset;

  useEffect(() => {
    if (activeTab === 'simulations' && rawStatus && !VALID_SIMULATION_STATUSES.has(rawStatus as SimulationStatusFilter)) {
      replaceQuery({ status: null, page: 1 });
    }
    if (activeTab === 'account-requests' && rawStatus && !VALID_ACCOUNT_STATUSES.has(rawStatus as RequestStatusFilter)) {
      replaceQuery({ status: null, page: 1 });
    }
  }, [activeTab, rawStatus, replaceQuery]);

  useEffect(() => {
    setInputPreview(null);
    resetInputPreviewMutation();
  }, [selectedSimulationId, resetInputPreviewMutation]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && simulationsQuery.isSuccess
      && requestPage > 1
      && simulationsQuery.data.items.length === 0
    ) {
      toast({
        title: 'No more simulations',
        description: 'Returning to the previous page.',
      });
      replaceQuery({ page: requestPage - 1 });
    }
  }, [
    activeTab,
    simulationsQuery.isSuccess,
    simulationsQuery.data,
    requestPage,
    replaceQuery,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && selectedSimulationId
      && selectedSimulationQuery.isError
      && isApiError(selectedSimulationQuery.error)
      && selectedSimulationQuery.error.status === 404
    ) {
      toast({
        title: 'Simulation not found',
        description: 'The selected simulation is no longer available.',
        variant: 'destructive',
      });
      replaceQuery({ simulationId: null });
    }
  }, [
    activeTab,
    selectedSimulationId,
    selectedSimulationQuery.isError,
    selectedSimulationQuery.error,
    replaceQuery,
    toast,
  ]);

  const reviewMutation = useMutation({
    mutationFn: async (state: ReviewDialogState) => reviewAccountRequest(state.request.requestId, {
      action: state.action,
      role: state.action === 'approve' ? reviewRole : undefined,
      reason: state.action === 'reject' ? rejectReason || undefined : undefined,
    }),
    onSuccess: async () => {
      toast({ title: 'Account request updated' });
      setReviewDialog(null);
      setRejectReason('');
      setReviewRole('user');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
      ]);
    },
    onError: async (error) => {
      const isAlreadyReviewedRequest = isApiError(error) && error.status === 409;
      toast({
        title: isAlreadyReviewedRequest
          ? 'Account request already reviewed'
          : 'Account request update failed',
        description: isAlreadyReviewedRequest
          ? '이미 처리된 계정 요청입니다. 최신 목록을 다시 불러옵니다.'
          : formatError(error),
        variant: 'destructive',
      });
      if (isAlreadyReviewedRequest) {
        await queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] });
      }
    },
  });

  const userMutation = useMutation({
    mutationFn: (state: UserUpdateDialogState) => updateAdminUser(state.user.userId, {
      role: state.role,
      status: state.status,
    }),
    onSuccess: async () => {
      toast({ title: 'User updated' });
      setUserDialog(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.authMe() }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'User update failed',
        description: formatError(error),
        variant: 'destructive',
      });
    },
  });

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (meQuery.isError) {
    return (
      <PageMessage
        title="PFM admin authentication required"
        description={formatError(meQuery.error)}
        action={<Button onClick={() => router.push('/pfm_chat/login')}>Go to PFM login</Button>}
      />
    );
  }

  if (!canUseAdmin) {
    return (
      <PageMessage
        title="Admin permission required"
        description="This console requires an active PFM account with admin role."
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">PFM Admin Console</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {meQuery.data.name} ({meQuery.data.loginId}) - {meQuery.data.organization || 'No organization'}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            healthQuery.refetch();
            readyQuery.refetch();
            accountRequestsQuery.refetch();
            usersQuery.refetch();
            simulationsQuery.refetch();
            selectedSimulationQuery.refetch();
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => replaceQuery({ tab: value, page: 1 })}
        className="space-y-4"
      >
        <TabsList className="grid w-full max-w-2xl grid-cols-4">
          <TabsTrigger value="overview">System</TabsTrigger>
          <TabsTrigger value="account-requests">Requests</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="simulations">Simulations</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Health</CardTitle>
                <CardDescription>API, AI, Lab, and storage service status.</CardDescription>
              </CardHeader>
              <CardContent>
                {healthQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Health check failed</AlertTitle>
                    <AdminErrorDescription error={healthQuery.error} />
                  </Alert>
                )}
                <div className="mb-4 flex items-center justify-between">
                  <Badge variant={statusBadgeVariant(healthQuery.data?.status || 'unknown')}>
                    {healthQuery.data?.status || (healthQuery.isLoading ? 'loading' : 'unknown')}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(healthQuery.data?.timestamp)}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ServiceCard label="API" value={healthQuery.data?.services.api} />
                  <ServiceCard label="AI" value={healthQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={healthQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={healthQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Readiness</CardTitle>
                <CardDescription>Whether PFM dependencies are ready for workloads.</CardDescription>
              </CardHeader>
              <CardContent>
                {readyQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Readiness check failed</AlertTitle>
                    <AdminErrorDescription error={readyQuery.error} />
                  </Alert>
                )}
                <div className="mb-4">
                  <Badge variant={readyQuery.data?.ready ? 'default' : 'secondary'}>
                    {readyQuery.data?.ready ? 'ready' : readyQuery.isLoading ? 'loading' : 'not ready'}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <ServiceCard label="AI" value={readyQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={readyQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={readyQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="account-requests">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle>Account Requests</CardTitle>
                  <CardDescription>Review pending PFM account approvals.</CardDescription>
                </div>
                <div className="w-full md:w-48">
                  <Select
                    value={requestStatus}
                    onValueChange={(value) => replaceQuery({ status: value, page: 1 })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {accountRequestsQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Request list failed</AlertTitle>
                  <AdminErrorDescription error={accountRequestsQuery.error} />
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountRequestsQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Loading requests...
                      </TableCell>
                    </TableRow>
                  ) : accountRequestsQuery.data?.items.length ? (
                    accountRequestsQuery.data.items.map((request) => (
                      <TableRow key={request.requestId}>
                        <TableCell className="font-medium">{request.name}</TableCell>
                        <TableCell className="font-mono text-xs">{request.userId}</TableCell>
                        <TableCell>{request.organization || '-'}</TableCell>
                        <TableCell className="max-w-[260px] truncate">{request.purpose}</TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(request.status)}>{request.status}</Badge>
                        </TableCell>
                        <TableCell>{formatDate(request.requestedAt)}</TableCell>
                        <TableCell className="text-right">
                          {request.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReviewRole('user');
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'approve' });
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'reject' });
                                }}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Reviewed</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No account requests.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Page {accountRequestsQuery.data?.page || requestPage} - Total{' '}
                  {accountRequestsQuery.data?.total ?? '-'}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={requestPage <= 1 || accountRequestsQuery.isFetching}
                    onClick={() => replaceQuery({ page: requestPage - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      accountRequestsQuery.isFetching
                      || !accountRequestsQuery.data
                      || requestPage * requestSize >= accountRequestsQuery.data.total
                    }
                    onClick={() => replaceQuery({ page: requestPage + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCog className="h-5 w-5" />
                Users
              </CardTitle>
              <CardDescription>Manage PFM account role and active status.</CardDescription>
            </CardHeader>
            <CardContent>
              {usersQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>User list failed</AlertTitle>
                  <AdminErrorDescription error={usersQuery.error} />
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Loading users...
                      </TableCell>
                    </TableRow>
                  ) : usersQuery.data?.items.length ? (
                    usersQuery.data.items.map((user) => (
                      <TableRow key={user.userId}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell className="font-mono text-xs">{user.loginId}</TableCell>
                        <TableCell>{user.organization || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(user.status)}>{user.status}</Badge>
                        </TableCell>
                        <TableCell>{formatDate(user.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setUserDialog({
                              user,
                              role: user.role,
                              status: user.status,
                            })}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No users.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="simulations" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.85fr)]">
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
                        onValueChange={(value) => replaceQuery({
                          status: value === 'all' ? null : value,
                          page: 1,
                        })}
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
                        onChange={(event) => replaceQuery({
                          ownerUserId: event.target.value.trim() || null,
                          page: 1,
                        })}
                        placeholder="account UUID"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Size</Label>
                      <Select
                        value={String(requestSize)}
                        onValueChange={(value) => replaceQuery({
                          size: Number(value),
                          page: 1,
                        })}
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
                {simulationsQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Simulation list failed</AlertTitle>
                    <AdminErrorDescription error={simulationsQuery.error} />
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
                      {simulationsQuery.isLoading ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            Loading simulations...
                          </TableCell>
                        </TableRow>
                      ) : simulationsQuery.data?.items.length ? (
                        simulationsQuery.data.items.map((simulation: AdminSimulationSummary) => {
                          const isSelected = selectedSimulationId === simulation.simulationId;
                          return (
                            <TableRow
                              key={simulation.simulationId}
                              className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                              onClick={() => replaceQuery({ simulationId: simulation.simulationId })}
                            >
                              <TableCell className="max-w-[260px] truncate font-medium">
                                {simulation.title}
                              </TableCell>
                              <TableCell>{simulation.owner.name}</TableCell>
                              <TableCell className="font-mono text-xs">
                                {simulation.owner.userId}
                              </TableCell>
                              <TableCell>
                                <Badge variant={statusBadgeVariant(simulation.status)}>
                                  {simulation.status}
                                </Badge>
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
                      disabled={requestPage <= 1 || simulationsQuery.isFetching}
                      onClick={() => replaceQuery({ page: requestPage - 1 })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        simulationsQuery.isFetching
                        || !simulationsQuery.data
                        || simulationsQuery.data.items.length !== requestSize
                      }
                      onClick={() => replaceQuery({ page: requestPage + 1 })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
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
                ) : selectedSimulationQuery.isLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading simulation detail...
                  </div>
                ) : selectedSimulationQuery.isError ? (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Simulation detail failed</AlertTitle>
                    <AdminErrorDescription error={selectedSimulationQuery.error} />
                  </Alert>
                ) : selectedSimulationQuery.data ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold leading-tight">
                          {selectedSimulationQuery.data.title}
                        </h2>
                        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                          {selectedSimulationQuery.data.simulationId}
                        </p>
                      </div>
                      <Badge variant={statusBadgeVariant(selectedSimulationQuery.data.status)}>
                        {selectedSimulationQuery.data.status}
                      </Badge>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <DetailItem label="Chat Session" value={selectedSimulationQuery.data.chatSessionId || '-'} />
                      <DetailItem label="Executable" value={selectedSimulationQuery.data.isExecutable ? 'true' : 'false'} />
                      <DetailItem label="Simulation Type" value={selectedSimulationQuery.data.simulationType || '-'} />
                      <DetailItem label="Alloy System" value={selectedSimulationQuery.data.alloySystem || '-'} />
                      <DetailItem label="Created" value={formatDate(selectedSimulationQuery.data.createdAt)} />
                      <DetailItem label="Updated" value={formatDate(selectedSimulationQuery.data.updatedAt)} />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Missing Fields</p>
                      {selectedSimulationQuery.data.missingFields.length ? (
                        <div className="flex flex-wrap gap-2">
                          {selectedSimulationQuery.data.missingFields.map((field) => (
                            <Badge key={field} variant="outline">{field}</Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">None</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Composition</p>
                      <JsonBlock value={selectedSimulationQuery.data.composition} />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Parameters</p>
                      <JsonBlock value={selectedSimulationQuery.data.parameters} emptyLabel="{}" />
                    </div>

                    <div className="rounded-md border p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-medium">Input preview</p>
                          <p className="text-sm text-muted-foreground">
                            Available after the simulation becomes executable.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          disabled={
                            !selectedSimulationQuery.data.isExecutable
                            || inputPreviewMutation.isPending
                          }
                          onClick={() => inputPreviewMutation.mutate(selectedSimulationQuery.data.simulationId)}
                        >
                          {inputPreviewMutation.isPending ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <FileText className="mr-2 h-4 w-4" />
                          )}
                          Load Preview
                        </Button>
                      </div>
                      {!selectedSimulationQuery.data.isExecutable && (
                        <p className="mt-3 text-sm text-muted-foreground">
                          The simulation is not executable yet.
                        </p>
                      )}
                      {inputPreviewMutation.isError && (
                        <Alert variant="destructive" className="mt-3">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Input preview failed</AlertTitle>
                          <AdminErrorDescription error={inputPreviewMutation.error} />
                        </Alert>
                      )}
                      {inputPreview && inputPreview.simulationId === selectedSimulationQuery.data.simulationId && (
                        <div className="mt-4 space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <DetailItem label="Filename" value={inputPreview.filename} />
                            <DetailItem label="Generated" value={formatDate(inputPreview.generatedAt)} />
                          </div>
                          <DetailItem label="Summary" value={inputPreview.summary} />
                          <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
                            {inputPreview.content}
                          </pre>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-md border border-dashed p-3">
                        <p className="font-medium">Jobs</p>
                        <p className="text-sm text-muted-foreground">
                          Job operations are scheduled for Phase 04.
                        </p>
                      </div>
                      <div className="rounded-md border border-dashed p-3">
                        <p className="font-medium">Results</p>
                        <p className="text-sm text-muted-foreground">
                          Result inspection is scheduled for Phase 05.
                        </p>
                      </div>
                    </div>
                  </>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!reviewDialog} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.action === 'approve' ? 'Approve account request' : 'Reject account request'}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog?.request.name} ({reviewDialog?.request.userId})
            </DialogDescription>
          </DialogHeader>
          {reviewDialog?.action === 'approve' ? (
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={reviewRole} onValueChange={(value) => setReviewRole(value as UserRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">user</SelectItem>
                  <SelectItem value="admin">admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Reason</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Optional rejection reason"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={reviewDialog?.action === 'reject' ? 'destructive' : 'default'}
              disabled={!reviewDialog || reviewMutation.isPending}
              onClick={() => reviewDialog && reviewMutation.mutate(reviewDialog)}
            >
              {reviewMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!userDialog} onOpenChange={(open) => !open && setUserDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update user account</AlertDialogTitle>
            <AlertDialogDescription>
              Change role or status for {userDialog?.user.name}. This takes effect for future protected API calls.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {userDialog && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={userDialog.role}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    role: value as UserRole,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">user</SelectItem>
                    <SelectItem value="admin">admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={userDialog.status}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    status: value as UserStatus,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="inactive">inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!userDialog || userMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (userDialog) userMutation.mutate(userDialog);
              }}
            >
              {userMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
